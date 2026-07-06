/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPNodeUpdateData } from "@espressif/rmng-base-sdk";
import type { MatterDeviceUpdate } from "../../types/subscription";
import {
  MatterNodeTypes,
  MatterClusterId,
  MatterAttributeId,
  RMNG_PARAMS,
  MATTER_SUBSCRIPTION_DEFAULT_DEVICE_NAME,
  MATTER_SUBSCRIPTION_NODE_PARAMS_CHANGED_EVENT,
  MatterSubscriptionErrorMessages,
} from "../constants";

/** Transforms a raw Matter value to the RMNG param value. */
type ParamTransformer = (value: unknown) => unknown;

/** Per-attribute config: RMNG param name and optional value transformer. */
interface AttributeMapEntry {
  param: string;
  transform?: ParamTransformer;
}

/** Map clusterId -> attributeId -> { param, transform }. Add new clusters/attributes here. */
const CLUSTER_ATTRIBUTE_MAP: Record<number, Record<number, AttributeMapEntry>> = {
  [MatterClusterId.ON_OFF]: {
    [MatterAttributeId.ON_OFF]: {
      param: RMNG_PARAMS.POWER,
      transform: (v) => v === true || v === 1,
    },
  },
  [MatterClusterId.LEVEL_CONTROL]: {
    [MatterAttributeId.CURRENT_LEVEL]: {
      param: RMNG_PARAMS.BRIGHTNESS,
      transform: (v) => (typeof v === "number" ? v : 0),
    },
  },
  [MatterClusterId.COLOR_CONTROL]: {
    [MatterAttributeId.CURRENT_HUE]: {
      param: RMNG_PARAMS.HUE,
      transform: (v) => (typeof v === "number" ? v : 0),
    },
    [MatterAttributeId.CURRENT_SATURATION]: {
      param: RMNG_PARAMS.SATURATION,
      transform: (v) => (typeof v === "number" ? v : 0),
    },
    [MatterAttributeId.COLOR_TEMPERATURE_MIREDS]: {
      param: RMNG_PARAMS.CCT,
      // Device reports ColorTemperatureMireds; the UI slider works in Kelvin.
      // Kelvin = 1_000_000 / mireds (reciprocal), so live reports land in the
      // slider's Kelvin domain instead of clamping to its minimum. Guard against
      // 0 / non-numeric (mireds is 1..65279 per spec; 0 would divide-by-zero).
      transform: (v) =>
        typeof v === "number" && v > 0 ? Math.round(1_000_000 / v) : 0,
    },
  },
  [MatterClusterId.TEMPERATURE_MEASUREMENT]: {
    [MatterAttributeId.MEASURED_VALUE]: {
      param: RMNG_PARAMS.TEMPERATURE,
      transform: (v) => (typeof v === "number" ? v / 100 : 0),
    },
  },
};

/**
 * Transforms a Matter attribute update to RMNG param format (Power, Brightness, Hue, CCT, Temperature).
 * Maps Matter cluster/attribute IDs to RMNG param keys via CLUSTER_ATTRIBUTE_MAP; returns empty object if no mapping applies.
 *
 * @param matterUpdate - Raw Matter attribute update from the subscription adapter.
 * @returns Record keyed by device name (default single-endpoint) with param key-value pairs, or empty object.
 */
export function transformMatterToRMNG(
  matterUpdate: MatterDeviceUpdate
): Record<string, Record<string, unknown>> {
  const { clusterId, attributeId, value } = matterUpdate;

  const cluster = CLUSTER_ATTRIBUTE_MAP[clusterId];
  if (!cluster) return {};

  const attribute = cluster[attributeId];
  if (!attribute) return {};

  const { param, transform } = attribute;
  const params: Record<string, unknown> = {
    [param]: transform ? transform(value) : value,
  };

  return { [MATTER_SUBSCRIPTION_DEFAULT_DEVICE_NAME]: params };
}

/**
 * Formats the standard error message when fabric ID cannot be resolved for a node.
 *
 * @param nodeId - Node ID that could not be resolved.
 * @returns Full error message string for throwing.
 */
export function formatFabricIdResolveFailedError(nodeId: string): string {
  return `${MatterSubscriptionErrorMessages.FABRIC_ID_RESOLVE_FAILED} ${nodeId}`;
}

/**
 * Returns whether the given node is Matter-capable (pure_matter, rmng_matter, rainmaker_matter, or has Matter metadata).
 *
 * @param node - Node with optional type and metadata.
 * @returns true if the node supports Matter subscriptions.
 */
export function isMatterNode(node: {
  type?: string;
  metadata?: Record<string, unknown>;
}): boolean {
  const nodeType = node?.type?.toLowerCase?.();
  if (
    nodeType === MatterNodeTypes.PURE_MATTER ||
    nodeType === MatterNodeTypes.RMNG_MATTER ||
    nodeType === MatterNodeTypes.RAINMAKER_MATTER
  ) {
    return true;
  }
  const meta = node?.metadata;
  return !!(meta?.matter_node_id ?? meta?.matterNodeId);
}

/**
 * Builds ESPNodeUpdateData from a Matter attribute update for a given node and channel.
 * Returns null when the transformed payload is empty (no RMNG params to emit).
 *
 * @param nodeId - Node ID the update applies to.
 * @param channelId - Subscription channel ID (source).
 * @param matterUpdate - Raw Matter attribute update from the adapter.
 * @returns ESPNodeUpdateData to forward to callbacks, or null if no mapping applied.
 */
export function buildNodeUpdateFromMatterUpdate(
  nodeId: string,
  channelId: string,
  matterUpdate: MatterDeviceUpdate
): ESPNodeUpdateData | null {
  const payload = transformMatterToRMNG(matterUpdate);
  if (Object.keys(payload).length === 0) return null;

  return {
    nodeId,
    source: channelId,
    eventType: MATTER_SUBSCRIPTION_NODE_PARAMS_CHANGED_EVENT,
    payload,
    metadata: {
      endpointId: matterUpdate.endpointId,
      clusterId: matterUpdate.clusterId,
      attributeId: matterUpdate.attributeId,
    },
  };
}
