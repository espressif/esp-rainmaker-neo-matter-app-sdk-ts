/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Logger,
  type ESPAPIResponse,
  type ESPRMNeoNode,
  type ESPTransportInterface,
} from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import type { ESPRMNeoMatterParamAddress } from "../../types/node";
import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import {
  readXyColorParams,
  writeXyColorParam,
} from "../ESPRMNeoMatterHelpers/XyColorControl";
import {
  attributeToParams,
  planParamWrite,
  subscriptionPaths,
  type CommandInvoke,
  type ParamValue,
} from "../../mapping/bindings";
import {
  raisingInputFromEndpointTree,
  type RaisingBinding,
} from "../../mapping/raise";
import { readMatterEndpointTopology } from "../ESPRMNeoMatterHelpers/ReadMatterEndpointTopology";
import {
  attributeCacheKey,
  cachedSiblings,
} from "../ESPRMNeoMatterHelpers/DerivedNodeModel";
import { reportDerivedParams } from "../ESPRMNeoMatterHelpers/DerivedShadowRelay";
import { setLiveParamValue } from "../../utils/helpers/liveParam";
import {
  MATTER_LOCAL_TRANSPORT_KEY,
  MatterAdapterError,
  MatterClusterSide,
  MatterLocalReadDeclined,
} from "../../utils/constants";

const logger = new Logger("MatterLocalTransport");

/**
 * Marker a cluster-registry resolver may return from `encodeValue` to route a
 * write as an invoke on a DIFFERENT cluster (e.g. RVC "Start" lives on
 * RvcOperationalState for read-back but must invoke RvcRunMode.ChangeToMode).
 * Shape-compatible with the classic app registry's marker.
 */
export const MATTER_CROSS_CLUSTER_INVOKE_MARKER = "__matterCrossClusterInvoke";

interface MatterCrossClusterInvokeMarker {
  [MATTER_CROSS_CLUSTER_INVOKE_MARKER]: true;
  clusterId: number;
  commandId: number;
  payload?: Record<string, unknown>;
}

function isCrossClusterInvokeMarker(
  candidate: unknown
): candidate is MatterCrossClusterInvokeMarker {
  return (
    candidate !== null &&
    typeof candidate === "object" &&
    (candidate as Record<string, unknown>)[
      MATTER_CROSS_CLUSTER_INVOKE_MARKER
    ] === true
  );
}

function requireControlAdapter() {
  const adapter = ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter;
  if (!adapter) {
    throw new Error(MatterAdapterError.CONTROL_NOT_CONFIGURED);
  }
  return adapter;
}

/**
 * Reflects a write the device acknowledged onto the live param instance.
 *
 * A write is otherwise only visible once an inbound update echoes it back, and
 * a hybrid's echo rides the MQTT shadow — seconds behind the Matter command,
 * and absent entirely when the node's subscribe failed. Without this the node
 * keeps serving the pre-write value to everything that rebuilds from it.
 * @param node - Node whose device model holds the param.
 * @param address - Compiled address identifying the device and param.
 * @param value - Value as the caller supplied it, not the encoded command id.
 */
function reflectWrittenValue(
  node: ESPRMNeoMatterNode,
  address: ESPRMNeoMatterParamAddress,
  value: unknown
): void {
  setLiveParamValue(node, address.deviceId, address.paramId, value);
}

/**
 * Narrows to a node this transport can address.
 *
 * Structural, not `isMatter`: a hybrid keeps its RainMaker device model (so it
 * never sets that flag) but gets a compiled index re-keyed onto its cloud ids,
 * which is all the write and read paths below need. Throwing here is the
 * documented way to decline — `delegatedTransportHandler` catches it and falls
 * through to the node's next transport.
 */
function asMatterNode(nodeRef?: ESPRMNeoNode): ESPRMNeoMatterNode {
  const node = nodeRef as ESPRMNeoMatterNode | undefined;
  if (!node?.matterNodeId || !node.matterParamIndex) {
    throw new Error(
      "matter_local transport requires a matterNodeId and a compiled Matter param index"
    );
  }
  return node;
}

/** Matter data-value type tag the native bridge expects, per mapping arg type. */
function tlvTypeFor(argType: string): string {
  if (argType === "bool") {
    return "Boolean";
  }
  if (argType === "string") {
    return "UTF8String";
  }
  if (/^(i|int)/.test(argType)) {
    return "SignedInteger";
  }
  if (/^(f|double)/.test(argType)) {
    return "Double";
  }
  return "UnsignedInteger";
}

/** Invoke payload as the tagged structure the native bridge expects. */
export function commandInvokePayload(
  cmd: CommandInvoke
): Record<string, unknown> | undefined {
  if (cmd.args.length === 0) {
    return undefined;
  }
  return {
    type: "Structure",
    value: cmd.args.map((a) => ({
      contextTag: a.field,
      data: { type: tlvTypeFor(a.type), value: a.value },
    })),
  };
}

/** Current values of the other params a composite binding depends on. */
function siblingParamValues(
  node: ESPRMNeoMatterNode,
  binding: RaisingBinding
): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  const device = node.devices?.find((d) => d.name === binding.deviceId);
  for (const param of device?.params ?? []) {
    if (param.type && param.value !== undefined && param.value !== null) {
      out[param.type] = param.value as ParamValue;
    }
  }
  return out;
}

/**
 * A node built from a stored derived config alone cannot know whether its
 * color params ride the HS attributes or the XY composite. Before the first
 * local read or write, walk the device's Descriptor once and rebind; an
 * unreachable device leaves the config-only bindings in place for next time.
 */
async function ensureDerivedBindings(node: ESPRMNeoMatterNode): Promise<void> {
  if (!node.derivedConfig || node.derivedBindingsVerified) {
    return;
  }
  const topology = await readMatterEndpointTopology(
    node.matterNodeId as string
  );
  if (topology) {
    node.rebindFromTopology(raisingInputFromEndpointTree(topology));
  }
}

/**
 * Derived node write: the mapping decides between a cluster command
 * (`write_as`, e.g. MoveToLevelWithOnOff) and attribute writes (composites,
 * strings, plain attributes), and translates the value either way.
 */
async function dispatchDerivedWrite(
  node: ESPRMNeoMatterNode,
  binding: RaisingBinding,
  value: unknown
): Promise<void> {
  const adapter = requireControlAdapter();
  const matterNodeId = node.matterNodeId as string;
  const paramValue = value as ParamValue;
  const siblings = siblingParamValues(node, binding);
  const { writes, command } = planParamWrite(binding, paramValue, siblings);
  if (command) {
    const result = await adapter.invoke(
      matterNodeId,
      command.endpointId,
      command.cluster,
      command.command,
      commandInvokePayload(command)
    );
    if (!result.success) {
      throw new Error(result.error ?? "Matter invoke failed");
    }
  } else {
    for (const w of writes) {
      const result = await adapter.write(
        matterNodeId,
        w.endpointId,
        w.cluster,
        w.attribute,
        w.value
      );
      if (!result.success) {
        throw new Error(result.error ?? "Matter write failed");
      }
    }
  }
  for (const w of writes) {
    node.matterAttributeCache[
      attributeCacheKey(w.endpointId, w.cluster, w.attribute)
    ] = w.value;
  }
  // The device accepted it: report the RainMaker value as the node would.
  reportDerivedParams(node, {
    [binding.deviceId]: { [binding.paramId]: paramValue },
  });
}

/**
 * Read every attribute behind a derived node's bindings, translate through
 * the mapping and update the live params. Composite params (hue/saturation
 * over XY) resolve once both attributes are in the cache.
 */
async function readDerivedParams(
  node: ESPRMNeoMatterNode,
  bindings: RaisingBinding[]
): Promise<Record<string, unknown>> {
  const adapter = requireControlAdapter();
  const matterNodeId = node.matterNodeId as string;
  const result: Record<string, Record<string, unknown>> = {};
  const paths = subscriptionPaths(bindings);
  for (const path of paths) {
    try {
      const read = await adapter.read(
        matterNodeId,
        path.endpointId,
        path.cluster,
        path.attribute
      );
      if (!read.success) {
        continue;
      }
      node.matterAttributeCache[
        attributeCacheKey(path.endpointId, path.cluster, path.attribute)
      ] = read.value;
    } catch (error) {
      logger.debug("matter_local read failed", {
        nodeId: node.nodeId,
        path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  for (const path of paths) {
    const key = attributeCacheKey(
      path.endpointId,
      path.cluster,
      path.attribute
    );
    if (!(key in node.matterAttributeCache)) {
      continue;
    }
    const updates = attributeToParams(
      bindings,
      path.endpointId,
      path.cluster,
      path.attribute,
      node.matterAttributeCache[key],
      cachedSiblings(node.matterAttributeCache, path.endpointId, path.cluster)
    );
    for (const u of updates) {
      (result[u.deviceId] ??= {})[u.paramId] = u.value;
      setLiveParamValue(node, u.deviceId, u.paramId, u.value);
    }
  }
  reportDerivedParams(node, result);
  return result;
}

async function dispatchParamWrite(
  node: ESPRMNeoMatterNode,
  address: ESPRMNeoMatterParamAddress,
  value: unknown
): Promise<void> {
  if (address.binding) {
    await ensureDerivedBindings(node);
    // The rebind may have replaced the address; write through the live one.
    const live = node.getParamAddress(address.deviceId, address.paramId);
    await dispatchDerivedWrite(node, live?.binding ?? address.binding, value);
    return;
  }
  const adapter = requireControlAdapter();
  const matterNodeId = node.matterNodeId as string;

  // XY-backed color param: the write is a MoveToColor pair invoke built from
  // this component plus the sibling's current value — no resolver encode.
  if (address.xyColorComponent !== undefined) {
    await writeXyColorParam(node, adapter, address, value);
    return;
  }

  const encoded = address.resolver
    ? address.resolver.encodeValue(String(value), address.rawModes)
    : value;

  if (isCrossClusterInvokeMarker(encoded)) {
    // The host param's command id (when declared) wins over the marker's.
    const commandId = address.commandId ?? encoded.commandId;
    const result = await adapter.invoke(
      matterNodeId,
      address.endpointId,
      encoded.clusterId,
      commandId,
      encoded.payload
    );
    if (!result.success) {
      throw new Error(result.error ?? "Matter invoke failed");
    }
    return;
  }

  if (address.writeAsCommand || address.commandId !== undefined) {
    // Classic parity: an explicit command id wins; otherwise a numeric encode
    // result IS the command id (OnOff: encode(true)=1 → command On).
    const commandId =
      address.commandId ?? (typeof encoded === "number" ? encoded : undefined);
    if (commandId === undefined) {
      throw new Error(
        `No Matter command id resolvable for param ${address.paramId}`
      );
    }
    const payload =
      encoded !== null && typeof encoded === "object"
        ? (encoded as Record<string, unknown>)
        : undefined;
    const result = await adapter.invoke(
      matterNodeId,
      address.endpointId,
      address.clusterId,
      commandId,
      payload
    );
    if (!result.success) {
      throw new Error(result.error ?? "Matter invoke failed");
    }
    return;
  }

  const attributeId = address.valueAttribute ?? address.attributeId;
  if (attributeId === undefined) {
    throw new Error(
      `No writable Matter attribute for param ${address.paramId}`
    );
  }
  const result = await adapter.write(
    matterNodeId,
    address.endpointId,
    address.clusterId,
    attributeId,
    encoded
  );
  if (!result.success) {
    throw new Error(result.error ?? "Matter write failed");
  }
}

/**
 * `matter_local` transport: bridges the base SDK's per-node transport dispatch
 * (`ESPRMNeoDeviceParam.setValue` → `delegatedTransportHandler`) onto the
 * native Matter control adapter. Registered per Matter node as a custom
 * transport manager; availability is governed by mDNS discovery adding the
 * `matter_local` entry to `node.availableTransports`.
 */
export class MatterLocalTransport implements ESPTransportInterface {
  async setParam(
    payload: Record<string, unknown>,
    nodeRef?: ESPRMNeoNode
  ): Promise<ESPAPIResponse> {
    const node = asMatterNode(nodeRef);
    const paramMap = (payload?.payload ?? {}) as Record<
      string,
      Record<string, unknown>
    >;

    for (const [deviceId, params] of Object.entries(paramMap)) {
      for (const [paramId, value] of Object.entries(params ?? {})) {
        const address = node.getParamAddress(deviceId, paramId);
        if (!address) {
          throw new Error(
            `Unknown Matter param ${deviceId}::${paramId} on node ${node.nodeId}`
          );
        }
        await dispatchParamWrite(node, address, value);
        reflectWrittenValue(node, address, value);
      }
    }
    return { message: "success" } as ESPAPIResponse;
  }

  async getParams(
    _payload: Record<string, unknown>,
    nodeRef?: ESPRMNeoNode
  ): Promise<Record<string, unknown>> {
    const node = asMatterNode(nodeRef);
    if ((node as { matterLocalControlOnly?: boolean }).matterLocalControlOnly) {
      // Declining lets `delegatedTransportHandler` fall through to the cloud,
      // which is the only source that returns the node's full param set. The
      // handler skips modes absent from `availableTransports` and rethrows the
      // LAST error, so when this leg is the only one the decline becomes the
      // caller's error — report the real condition instead of a fallback that
      // cannot happen.
      const hasCloudTransport = Object.keys(
        node.availableTransports ?? {}
      ).some((mode) => mode !== MATTER_LOCAL_TRANSPORT_KEY);
      throw new Error(
        hasCloudTransport
          ? MatterLocalReadDeclined.FALLING_BACK
          : MatterLocalReadDeclined.NO_CLOUD_TRANSPORT
      );
    }
    if (node.matterBindings) {
      await ensureDerivedBindings(node);
      return readDerivedParams(node, node.matterBindings);
    }
    const adapter = requireControlAdapter();
    const matterNodeId = node.matterNodeId as string;
    const result: Record<string, Record<string, unknown>> = {};

    for (const address of Object.values(node.matterParamIndex)) {
      if (
        address.clusterType !== MatterClusterSide.SERVER ||
        address.valueAttribute === undefined ||
        !address.resolver
      ) {
        continue;
      }
      try {
        const read = await adapter.read(
          matterNodeId,
          address.endpointId,
          address.clusterId,
          address.valueAttribute
        );
        if (!read.success) {
          continue;
        }
        const decoded = address.resolver.decodeValue(
          read.value,
          address.rawModes
        );
        (result[address.deviceId] ??= {})[address.paramId] = decoded;
        setLiveParamValue(node, address.deviceId, address.paramId, decoded);
      } catch (error) {
        logger.debug("matter_local read failed", {
          nodeId: node.nodeId,
          paramId: address.paramId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    // XY-backed color params have no per-param attribute to read above; their
    // values come from a CurrentX/CurrentY pair read per endpoint.
    for (const [deviceId, params] of Object.entries(
      await readXyColorParams(node, adapter)
    )) {
      Object.assign((result[deviceId] ??= {}), params);
    }
    return result;
  }
}

/** Shared transport instance registered on every Matter node. */
export const matterLocalTransport = new MatterLocalTransport();
