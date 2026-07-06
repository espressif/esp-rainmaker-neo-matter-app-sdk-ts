/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import type { ESPRMNGMatterLocalDiscoveryEventData } from "../../types/subscription";
import { MATTER_LOCAL_TRANSPORT_KEY } from "../../utils/constants";

interface MatterNodeRegistryRecord {
  nodeId: string;
  matterNodeId: string;
  fabricId?: string;
  nodeRef: ESPRMNGMatterNode;
}

const matterNodesByNodeId = new Map<string, MatterNodeRegistryRecord>();
const matterNodeIdToNodeIds = new Map<string, Set<string>>();

function isMatterNode(node: unknown): node is ESPRMNGMatterNode {
  return node instanceof ESPRMNGMatterNode;
}

function normalizeString(input: unknown): string | undefined {
  if (typeof input !== "string") {
    return undefined;
  }
  const normalized = input.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function normalizePort(input: unknown): number | undefined {
  if (typeof input === "number" && Number.isFinite(input)) {
    return input;
  }
  if (typeof input === "string" && input.trim().length > 0) {
    const parsedPort = Number.parseInt(input.trim(), 10);
    return Number.isNaN(parsedPort) ? undefined : parsedPort;
  }
  return undefined;
}

function parseMatterDiscoveryPayload(raw: Record<string, unknown>): {
  matterNodeId?: string;
  compressedFabricId?: string;
  fabricId?: string;
  host?: string;
  port?: number;
} {
  return {
    matterNodeId:
      normalizeString(raw.matterNodeId) ??
      normalizeString(raw.matter_node_id) ??
      normalizeString(raw.nodeId) ??
      normalizeString(raw.node_id),
    compressedFabricId:
      normalizeString(raw.compressedFabricId) ??
      normalizeString(raw.compressed_fabric_id),
    fabricId: normalizeString(raw.fabricId) ?? normalizeString(raw.fabric_id),
    host: normalizeString(raw.host),
    port: normalizePort(raw.port),
  };
}

function getRecordsByMatterNodeId(matterNodeId: string): MatterNodeRegistryRecord[] {
  const nodeIds = matterNodeIdToNodeIds.get(matterNodeId);
  if (!nodeIds) {
    return [];
  }
  const records: MatterNodeRegistryRecord[] = [];
  nodeIds.forEach((nodeId) => {
    const record = matterNodesByNodeId.get(nodeId);
    if (record) {
      records.push(record);
    }
  });
  return records;
}

function buildDiscoveryEventData(
  raw: Record<string, unknown>,
  record?: MatterNodeRegistryRecord
): ESPRMNGMatterLocalDiscoveryEventData {
  const payload = parseMatterDiscoveryPayload(raw);
  return {
    nodeId: record?.nodeId,
    matterNodeId: payload.matterNodeId ?? record?.matterNodeId,
    fabricId: payload.fabricId ?? record?.fabricId,
    compressedFabricId: payload.compressedFabricId,
    host: payload.host,
    port: payload.port,
    transportDetails: {
      type: MATTER_LOCAL_TRANSPORT_KEY,
      metadata: {
        host: payload.host,
        port: payload.port,
        fabricId: payload.fabricId ?? record?.fabricId,
        compressedFabricId: payload.compressedFabricId,
        matterNodeId: payload.matterNodeId ?? record?.matterNodeId,
      },
    },
    raw,
  };
}

function applyNodeLocalTransport(
  node: ESPRMNGMatterNode,
  discoveryData: ESPRMNGMatterLocalDiscoveryEventData
): void {
  const nodeWithTransport = node as ESPRMNGMatterNode & {
    availableTransports?: Record<string, unknown>;
    transportOrder?: string[];
  };

  if (!nodeWithTransport.availableTransports) {
    nodeWithTransport.availableTransports = {};
  }

  nodeWithTransport.availableTransports[MATTER_LOCAL_TRANSPORT_KEY] =
    discoveryData.transportDetails;

  const transportOrder = Array.isArray(nodeWithTransport.transportOrder)
    ? nodeWithTransport.transportOrder
    : [];

  if (!transportOrder.includes(MATTER_LOCAL_TRANSPORT_KEY)) {
    nodeWithTransport.transportOrder = [
      ...transportOrder,
      MATTER_LOCAL_TRANSPORT_KEY,
    ];
  }

  const nodeWithReachability = node as ESPRMNGMatterNode & {
    isLocallyReachable?: boolean;
  };
  nodeWithReachability.isLocallyReachable = true;
}

function clearNodeLocalTransport(node: ESPRMNGMatterNode): void {
  const nodeWithTransport = node as ESPRMNGMatterNode & {
    availableTransports?: Record<string, unknown>;
  };
  if (nodeWithTransport.availableTransports) {
    delete nodeWithTransport.availableTransports[MATTER_LOCAL_TRANSPORT_KEY];
  }

  const nodeWithReachability = node as ESPRMNGMatterNode & {
    isLocallyReachable?: boolean;
  };
  nodeWithReachability.isLocallyReachable = false;
}

function readFabricId(node: ESPRMNGMatterNode): string | undefined {
  return node.fabricId?.trim() || undefined;
}

function registerMatterNode(node: ESPRMNGMatterNode): void {
  const nodeId = node.nodeId;
  const matterNodeId = node.matterNodeId;
  if (!nodeId || !matterNodeId) {
    return;
  }

  const existing = matterNodesByNodeId.get(nodeId);
  if (existing?.matterNodeId && existing.matterNodeId !== matterNodeId) {
    const previousNodeIds = matterNodeIdToNodeIds.get(existing.matterNodeId);
    previousNodeIds?.delete(existing.nodeId);
    if (previousNodeIds && previousNodeIds.size === 0) {
      matterNodeIdToNodeIds.delete(existing.matterNodeId);
    }
  }

  const record: MatterNodeRegistryRecord = {
    nodeId,
    matterNodeId,
    fabricId: readFabricId(node),
    nodeRef: node,
  };

  matterNodesByNodeId.set(nodeId, record);

  if (!matterNodeIdToNodeIds.has(matterNodeId)) {
    matterNodeIdToNodeIds.set(matterNodeId, new Set());
  }
  matterNodeIdToNodeIds.get(matterNodeId)?.add(nodeId);
}

function registerMatterNodes(
  nodes: Array<ESPRMNGMatterNode | unknown> | undefined
): void {
  if (!Array.isArray(nodes)) {
    return;
  }
  nodes.forEach((node) => {
    if (isMatterNode(node)) {
      registerMatterNode(node);
    }
  });
}

function updateMatterNodeFromDiscoveryPayload(
  raw: Record<string, unknown>
): ESPRMNGMatterLocalDiscoveryEventData {
  const payload = parseMatterDiscoveryPayload(raw);
  if (!payload.matterNodeId) {
    return buildDiscoveryEventData(raw);
  }

  const candidates = getRecordsByMatterNodeId(payload.matterNodeId);
  const matchedRecord =
    candidates.find((record) => {
      if (!payload.fabricId) {
        return true;
      }
      return record.fabricId === payload.fabricId;
    }) ?? candidates[0];

  const discoveryData = buildDiscoveryEventData(raw, matchedRecord);
  if (matchedRecord) {
    applyNodeLocalTransport(matchedRecord.nodeRef, discoveryData);
  }
  return discoveryData;
}

function updateMatterNodeFromLostPayload(
  raw: Record<string, unknown>
): ESPRMNGMatterLocalDiscoveryEventData {
  const payload = parseMatterDiscoveryPayload(raw);
  if (!payload.matterNodeId) {
    return buildDiscoveryEventData(raw);
  }

  const candidates = getRecordsByMatterNodeId(payload.matterNodeId);
  const matchedRecord =
    candidates.find((record) => {
      if (!payload.fabricId) {
        return true;
      }
      return record.fabricId === payload.fabricId;
    }) ?? candidates[0];

  if (matchedRecord) {
    clearNodeLocalTransport(matchedRecord.nodeRef);
  }

  return buildDiscoveryEventData(raw, matchedRecord);
}

export {
  registerMatterNode,
  registerMatterNodes,
  updateMatterNodeFromDiscoveryPayload,
  updateMatterNodeFromLostPayload,
};
