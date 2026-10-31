/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoNode } from "@espressif/rainmaker-neo-base-sdk";
import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import {
  compileMatterNodeModel,
  parseEndpointsFromMatterMetadata,
} from "./BuildMatterNodeModel";
import { matterLocalTransport } from "../ESPRMNeoMatterTransport/MatterLocalTransport";
import { readMatterEndpointTopology } from "./ReadMatterEndpointTopology";
import { MATTER_LOCAL_TRANSPORT_KEY } from "../../utils/constants";
import type { ESPRMNeoMatterParamAddress } from "../../types/node";

const logger = new Logger("HybridMatterLocalControl");

/** Cloud param names that drive the same control as a registry param. */
const CLOUD_PARAM_NAME_ALIASES: Readonly<Record<string, readonly string[]>> = {
  CCT: ["ColorTemperature"],
};

/**
 * Endpoint topology per Matter operational id, kept so a rebuilt hybrid can be
 * re-rigged. The whole control leg — param index, custom transport manager,
 * transport order — lives on a node *instance*, and every `getNode` / group
 * sync mints a fresh one, so without this the leg survives only until the next
 * node refresh and control silently falls back to the cloud.
 */
const hybridMetadataByMatterNodeId = new Map<string, Record<string, unknown>>();

/** A base node carrying enough Matter identity to control over the fabric. */
export type HybridControllableNode = ESPRMNeoNode & {
  matterNodeId?: string;
  matterParamIndex?: Record<string, ESPRMNeoMatterParamAddress>;
  /** Set on hybrids: the Matter leg carries writes only, never a param read. */
  matterLocalControlOnly?: boolean;
  getParamAddress?: (
    deviceId: string,
    paramId: string
  ) => ESPRMNeoMatterParamAddress | undefined;
};

type DeviceLike = { name?: string; params?: { id?: string }[] };

/**
 * Pairs the node's cloud devices with the Matter endpoints that back them.
 *
 * A cloud param carries nothing that ties it to an endpoint, so anything other
 * than an unambiguous pairing is refused rather than guessed — the same stance
 * the classic adaptor takes when a name matches on several devices.
 * @param cloudDevices - Devices built from the node's RainMaker config.
 * @param matterDeviceIds - Endpoint-hex device ids from the compiled model.
 * @returns Cloud device name → Matter device id, empty when ambiguous.
 */
function pairDevicesToEndpoints(
  cloudDevices: DeviceLike[],
  matterDeviceIds: string[]
): Map<string, string> {
  const pairs = new Map<string, string>();
  const named = cloudDevices.filter((device) => Boolean(device?.name));
  if (named.length === 0 || matterDeviceIds.length === 0) {
    return pairs;
  }
  if (named.length === 1) {
    pairs.set(named[0].name as string, matterDeviceIds[0]);
    return pairs;
  }
  if (named.length !== matterDeviceIds.length) {
    logger.debug("ambiguous hybrid device/endpoint pairing; skipping", {
      cloudDevices: named.length,
      matterDevices: matterDeviceIds.length,
    });
    return pairs;
  }
  named.forEach((device, index) => {
    pairs.set(device.name as string, matterDeviceIds[index]);
  });
  return pairs;
}

/**
 * Matter device ids present in a compiled index, in endpoint order.
 * @param paramIndex - Compiled index keyed `matterDeviceId::registryParamName`.
 */
function collectMatterDeviceIds(
  paramIndex: Record<string, ESPRMNeoMatterParamAddress>
): string[] {
  const byDeviceId = new Map<string, number>();
  for (const address of Object.values(paramIndex)) {
    if (!byDeviceId.has(address.deviceId)) {
      byDeviceId.set(address.deviceId, address.endpointId);
    }
  }
  return [...byDeviceId.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([deviceId]) => deviceId);
}

/**
 * Compiles a Matter param index for a hybrid, keyed by its *cloud* ids.
 *
 * A hybrid publishes RainMaker params with no `(endpoint, cluster, attribute)`
 * on them, so the Matter address is recovered by compiling the device's
 * endpoint metadata through the cluster registry and then matching the
 * registry's param name against the cloud param name — the forward direction
 * of the name matching the classic adaptor already uses for inbound frames.
 * Re-keying to the cloud ids matters: the transport is handed cloud device and
 * param ids on write, and writes its read results back under the same ids.
 * @param node - Hybrid node with its cloud devices already built.
 * @param matterMetadata - Endpoint topology captured at commissioning.
 * @returns `deviceName::paramName` → Matter address; empty when nothing mapped.
 */
export function buildHybridMatterParamIndex(
  node: HybridControllableNode,
  matterMetadata: Record<string, unknown>
): Record<string, ESPRMNeoMatterParamAddress> {
  const endpoints = parseEndpointsFromMatterMetadata(matterMetadata);
  if (endpoints.length === 0) {
    return {};
  }

  const model = compileMatterNodeModel(endpoints, {
    nodeId: node.nodeId,
    groupId: node.groupId,
    matterNodeId: node.matterNodeId,
  });

  const cloudDevices = (node.devices ?? []) as DeviceLike[];
  const pairs = pairDevicesToEndpoints(
    cloudDevices,
    collectMatterDeviceIds(model.paramIndex)
  );
  if (pairs.size === 0) {
    return {};
  }

  const index: Record<string, ESPRMNeoMatterParamAddress> = {};
  for (const device of cloudDevices) {
    const matterDeviceId = device.name ? pairs.get(device.name) : undefined;
    if (!device.name || !matterDeviceId) {
      continue;
    }
    for (const param of device.params ?? []) {
      const paramId = param?.id;
      if (!paramId) {
        continue;
      }
      const address = findAddressForCloudParam(
        model.paramIndex,
        matterDeviceId,
        paramId
      );
      if (!address) {
        continue;
      }
      // Re-key onto the cloud ids the base SDK dispatches with.
      index[`${device.name}::${paramId}`] = {
        ...address,
        deviceId: device.name,
        paramId,
      };
    }
  }
  return index;
}

/**
 * Finds the compiled address whose registry param name matches a cloud param.
 * @param paramIndex - Compiled index keyed `matterDeviceId::registryParamName`.
 * @param matterDeviceId - Endpoint-hex device id paired to the cloud device.
 * @param cloudParamId - Cloud param name to resolve.
 */
function findAddressForCloudParam(
  paramIndex: Record<string, ESPRMNeoMatterParamAddress>,
  matterDeviceId: string,
  cloudParamId: string
): ESPRMNeoMatterParamAddress | undefined {
  const direct = paramIndex[`${matterDeviceId}::${cloudParamId}`];
  if (direct) {
    return direct;
  }
  for (const [registryName, aliases] of Object.entries(
    CLOUD_PARAM_NAME_ALIASES
  )) {
    if (aliases.includes(cloudParamId)) {
      const aliased = paramIndex[`${matterDeviceId}::${registryName}`];
      if (aliased) {
        return aliased;
      }
    }
  }
  return undefined;
}

/**
 * Gives a hybrid the `matter_local` control leg, ahead of its cloud legs.
 *
 * `delegatedTransportHandler` walks `transportOrder`, skips modes absent from
 * `availableTransports`, and falls through to the next mode when one throws —
 * so putting `matter_local` first yields local-first control with an automatic
 * cloud fallback, and a node that was never locally discovered goes straight
 * to the cloud. Deliberately does not set `isMatter`: that flag would hand the
 * node to the Matter subscription channel, which outranks MQTT and would
 * replace the shadow updates a hybrid still depends on.
 * @param node - Hybrid node already stamped with its `matterNodeId`.
 * @param matterMetadata - Endpoint topology captured at commissioning.
 * @returns True when a local control leg was attached.
 */
export function attachHybridMatterLocalControl(
  node: HybridControllableNode,
  matterMetadata: Record<string, unknown>
): boolean {
  if (!node.matterNodeId) {
    return false;
  }
  const index = buildHybridMatterParamIndex(node, matterMetadata);
  if (Object.keys(index).length === 0) {
    logger.debug("no hybrid Matter param mapped; staying cloud-only", {
      nodeId: node.nodeId,
    });
    return false;
  }

  node.matterParamIndex = index;
  // Only the params with a registry counterpart map, so a Matter read would
  // return a subset of what the node actually publishes and look like the rest
  // vanished. Writes go local; state stays on the shadow.
  node.matterLocalControlOnly = true;
  node.getParamAddress = (deviceId: string, paramId: string) =>
    index[`${deviceId}::${paramId}`];
  node.addCustomTransportManager(
    MATTER_LOCAL_TRANSPORT_KEY,
    matterLocalTransport
  );
  node.transportOrder = [
    MATTER_LOCAL_TRANSPORT_KEY,
    ...(node.transportOrder ?? []).filter(
      (mode) => mode !== MATTER_LOCAL_TRANSPORT_KEY
    ),
  ];
  hybridMetadataByMatterNodeId.set(
    node.matterNodeId.toUpperCase(),
    matterMetadata
  );
  logger.debug("hybrid matter_local control attached", {
    nodeId: node.nodeId,
    params: Object.keys(index).length,
  });
  return true;
}

/**
 * Gives a hybrid its local control leg using topology read off the device.
 *
 * The fallback for a hybrid commissioned on a *different* phone: the topology
 * is captured locally at commissioning and never reaches the cloud, so this
 * phone has none and the node stays cloud-only however reachable it is.
 * Reading Descriptor recovers the same facts from the device.
 *
 * Only call this for a node already known to be LAN-reachable — the reads ride
 * a CASE session, and on an unreachable node each one burns its full timeout.
 * @param node - Hybrid node stamped with its `matterNodeId`, mutated in place.
 * @returns The topology when it was newly read, for the caller to cache; null
 * when nothing was read (already indexed, already known, or unreadable).
 */
export async function attachHybridMatterLocalControlFromDevice(
  node: HybridControllableNode
): Promise<Record<string, unknown> | null> {
  if (!node.matterNodeId || node.matterParamIndex) {
    return null;
  }
  const remembered = hybridMetadataByMatterNodeId.get(
    node.matterNodeId.toUpperCase()
  );
  if (remembered) {
    // Read once already this session; re-rig from memory, nothing to cache.
    attachHybridMatterLocalControl(node, remembered);
    return null;
  }
  const metadata = await readMatterEndpointTopology(node.matterNodeId);
  if (!metadata) {
    return null;
  }
  return attachHybridMatterLocalControl(node, metadata) ? metadata : null;
}

/**
 * Re-rigs a hybrid instance the caller just rebuilt, from the topology captured
 * when it was first attached — keeping local control alive across the node
 * refreshes (`getNodeDetails`, group sync) that replace the instance.
 * @param node - Freshly built hybrid node stamped with its `matterNodeId`.
 * @returns True when a local control leg was re-attached.
 */
export function reattachHybridMatterLocalControl(
  node: HybridControllableNode
): boolean {
  if (!node.matterNodeId || node.matterParamIndex) {
    return false;
  }
  const metadata = hybridMetadataByMatterNodeId.get(
    node.matterNodeId.toUpperCase()
  );
  return metadata ? attachHybridMatterLocalControl(node, metadata) : false;
}

/** Forgets every remembered hybrid topology (tests / logout). */
export function clearHybridMatterLocalControlMemory(): void {
  hybridMetadataByMatterNodeId.clear();
}
