/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import {
  MATTER_ATTRIBUTE_GATED_CLUSTER_IDS,
  MatterDescriptorRead,
  NodeConfigKeys,
} from "../../utils/constants";
import { formatHexId, parseHexId, toIdList } from "../../utils/helpers/hexId";

const logger = new Logger("ReadMatterEndpointTopology");

/**
 * Per-read ceiling. A read to a node that dropped off the LAN sits in CHIP
 * operational discovery for tens of seconds; this bounds the walk rather than
 * the read (the abandoned promise resolves later and is ignored).
 */
const READ_TIMEOUT_MS = 10_000;

/** Walks in flight, so repeated discovery events for one node read once. */
const inFlightByMatterNodeId = new Map<
  string,
  Promise<Record<string, unknown> | null>
>();

/** Resolves to `undefined` rather than rejecting, so one gap ends one branch. */
async function readAttribute(
  matterNodeId: string,
  endpointId: number,
  clusterId: number,
  attributeId: number
): Promise<unknown | undefined> {
  const adapter = ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter;
  if (!adapter) {
    return undefined;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      adapter.read(matterNodeId, endpointId, clusterId, attributeId),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), READ_TIMEOUT_MS);
      }),
    ]);
    if (!result) {
      logger.debug("descriptor read timed out", {
        matterNodeId,
        endpointId,
        attributeId,
      });
      return undefined;
    }
    return result.success ? result.value : undefined;
  } catch (error) {
    logger.debug("descriptor read failed", {
      matterNodeId,
      endpointId,
      attributeId,
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  } finally {
    // The loser of the race is abandoned, not cancelled — without this every
    // answered read leaves its ceiling timer holding the event loop.
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * First device type out of a DeviceTypeList.
 *
 * Entries are `DeviceTypeStruct`, and both native bridges render a Matter
 * struct as an object keyed by the stringified context tag — so the device
 * type sits under `"0"`. `parseHexId` alone cannot reach it: it unwraps the
 * list but then sees an object.
 */
function parseFirstDeviceTypeId(value: unknown): number | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  if (first && typeof first === "object") {
    const record = first as Record<string, unknown>;
    return parseHexId(record["0"] ?? record.deviceType ?? record.type);
  }
  return parseHexId(first);
}

/**
 * Reads a node's endpoint topology off the device over the Matter fabric, in
 * the shape `parseEndpointsFromMatterMetadata` already consumes.
 *
 * Exists because a hybrid's topology is never in the cloud (`/config` 403s for
 * a node that publishes its own config) and is captured locally at
 * commissioning — so a second phone has none, and the hybrid stays cloud-only
 * there however reachable it is. Descriptor (0x1D) carries the same facts, so
 * the device itself can supply them.
 *
 * Reads only what the compiler consumes: PartsList for the endpoint set,
 * ServerList per endpoint, DeviceTypeList for the non-root endpoints (the root
 * is never built as a device), and AttributeList only for the clusters whose
 * params are attribute-gated — five reads for a light, against the ~40 the
 * post-commission walk does. ClientList is skipped: client clusters compile to
 * raw params only, which no cloud param name can match.
 *
 * Serial by choice. This runs once per node per install, off the critical
 * path, and a hybrid is reachable over Wi-Fi where one CASE session is already
 * carrying retransmissions; concurrency would buy little and risk more.
 * @param matterNodeId - Matter operational node id, as advertised over mDNS.
 * @returns Commissioning-metadata-shaped topology, or null when unreadable.
 */
export async function readMatterEndpointTopology(
  matterNodeId: string
): Promise<Record<string, unknown> | null> {
  const key = matterNodeId.toUpperCase();
  const existing = inFlightByMatterNodeId.get(key);
  if (existing) {
    return existing;
  }
  const walk = walkEndpoints(matterNodeId).finally(() => {
    inFlightByMatterNodeId.delete(key);
  });
  inFlightByMatterNodeId.set(key, walk);
  return walk;
}

async function walkEndpoints(
  matterNodeId: string
): Promise<Record<string, unknown> | null> {
  if (!ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter) {
    logger.debug("no control adapter; cannot read topology", { matterNodeId });
    return null;
  }

  const parts = toIdList(
    await readAttribute(
      matterNodeId,
      MatterDescriptorRead.ROOT_ENDPOINT_ID,
      MatterDescriptorRead.CLUSTER_ID,
      MatterDescriptorRead.PARTS_LIST
    )
  );
  if (!parts) {
    // Descriptor is mandatory on every endpoint, so a miss here means the node
    // is not reachable (or not this fabric's) — not that it has no endpoints.
    logger.debug("PartsList unreadable; staying cloud-only", { matterNodeId });
    return null;
  }

  const endpointIds = [
    ...new Set([MatterDescriptorRead.ROOT_ENDPOINT_ID, ...parts]),
  ].sort((a, b) => a - b);
  const endpoints: Record<string, unknown> = {};

  for (const endpointId of endpointIds) {
    const serverClusters = toIdList(
      await readAttribute(
        matterNodeId,
        endpointId,
        MatterDescriptorRead.CLUSTER_ID,
        MatterDescriptorRead.SERVER_LIST
      )
    );
    if (!serverClusters || serverClusters.length === 0) {
      continue;
    }

    const servers: Record<string, unknown> = {};
    for (const clusterId of serverClusters) {
      servers[formatHexId(clusterId)] =
        MATTER_ATTRIBUTE_GATED_CLUSTER_IDS.includes(clusterId)
          ? {
              attributes: await readClusterAttributes(
                matterNodeId,
                endpointId,
                clusterId
              ),
            }
          : {};
    }

    const endpoint: Record<string, unknown> = {
      [NodeConfigKeys.CLUSTERS]: { [NodeConfigKeys.SERVERS]: servers },
    };
    if (endpointId !== MatterDescriptorRead.ROOT_ENDPOINT_ID) {
      // The root is skipped when devices are built, so its device type is dead
      // weight — one read saved per node.
      const deviceType = parseFirstDeviceTypeId(
        await readAttribute(
          matterNodeId,
          endpointId,
          MatterDescriptorRead.CLUSTER_ID,
          MatterDescriptorRead.DEVICE_TYPE_LIST
        )
      );
      if (deviceType !== undefined) {
        endpoint.deviceType = deviceType;
      }
    }
    endpoints[formatHexId(endpointId)] = endpoint;
  }

  if (Object.keys(endpoints).length === 0) {
    return null;
  }
  logger.debug("read endpoint topology from device", {
    matterNodeId,
    endpoints: Object.keys(endpoints).length,
  });
  return { [NodeConfigKeys.ENDPOINTS]: endpoints };
}

/**
 * Advertised attributes of one cluster; `[]` when unreadable, which the
 * compiler reads as "unknown" and fails open.
 */
async function readClusterAttributes(
  matterNodeId: string,
  endpointId: number,
  clusterId: number
): Promise<number[]> {
  const attributes = toIdList(
    await readAttribute(
      matterNodeId,
      endpointId,
      clusterId,
      MatterDescriptorRead.ATTRIBUTE_LIST
    )
  );
  return attributes ?? [];
}
