/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NodeCapabilityInfo } from "@espressif/rmng-base-sdk";
import {
  ESPRMNGNode,
  Logger,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../../ESPRMNGFabric";
import { ESPRMNGMatterNode } from "../../../ESPRMNGMatterNode";
import { createMinimalRmngNode } from "./createMinimalRmngNode";
import {
  buildMatterNodeFromGroupContext,
  resolveRmngNodeCapabilityContext,
} from "./buildMatterNodeFromGroupContext";
import { buildSyntheticPureMatterCapability } from "./nodeCapabilities";

const logger = new Logger("TransformGroupNodes");

export interface TransformGroupNodesOptions {
  fromCloud?: boolean;
}

export interface TransformGroupNodesSource {
  groupId: string;
  nodeIds?: string[];
  nodeDetails?: Record<string, NodeCapabilityInfo>;
  getNode(nodeId: string, fromCloud?: boolean): Promise<ESPRMNGNode>;
}

async function loadRmngNodeForGroup(
  group: TransformGroupNodesSource,
  nodeId: string,
  fromCloud: boolean
): Promise<ESPRMNGNode | null> {
  try {
    return await group.getNode(nodeId, fromCloud);
  } catch (error) {
    logger.debug("getNode failed during transformGroupNodes", {
      groupId: group.groupId,
      nodeId,
      reason: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Loads fabric/group nodes with Matter-aware recovery when cloud config is missing.
 * Returns {@link ESPRMNGMatterNode} for Matter-capable entries; plain {@link ESPRMNGNode} otherwise.
 */
export async function transformGroupNodes(
  group: TransformGroupNodesSource,
  options?: TransformGroupNodesOptions
): Promise<(ESPRMNGNode | ESPRMNGMatterNode)[]> {
  const fromCloud = options?.fromCloud ?? true;
  const fabricId =
    group instanceof ESPRMNGFabric
      ? group.fabricDetails?.fabric_id
      : undefined;
  // A Matter-capable fabric is identified by fabric_id (root_ca may be absent in
  // skeletal group payloads). Used to recover config-less (pure-Matter) nodes whose
  // cloud GET /config returns 500 and whose node_details was omitted/empty.
  const fabricIsMatterCapable =
    group instanceof ESPRMNGFabric && Boolean(group.fabricDetails?.fabric_id);
  const nodeIds = group.nodeIds ?? [];
  const out: (ESPRMNGNode | ESPRMNGMatterNode)[] = [];

  for (const nodeId of nodeIds) {
    const capabilityInfo = group.nodeDetails?.[nodeId];
    let capabilityCtx = resolveRmngNodeCapabilityContext(capabilityInfo);

    let rmngNode = await loadRmngNodeForGroup(group, nodeId, fromCloud);

    if (!rmngNode) {
      // No cloud config row for this node (pure-Matter → GET /config 500). When
      // node_details carried no Matter capability but the node lives on a Matter
      // fabric, synthesize a pure-Matter capability so it still renders a card.
      if (!capabilityCtx.hasMatter && fabricIsMatterCapable) {
        capabilityCtx = buildSyntheticPureMatterCapability(nodeId);
        logger.info("recovered config-less node as pure-Matter", {
          groupId: group.groupId,
          nodeId,
        });
      }
      if (capabilityCtx.hasMatter) {
        rmngNode = createMinimalRmngNode(nodeId, group.groupId);
      }
    }

    if (!rmngNode) {
      continue;
    }

    out.push(
      buildMatterNodeFromGroupContext(
        rmngNode,
        capabilityCtx,
        group.groupId,
        fabricId
      )
    );
  }

  return out;
}

/**
 * Builds lightweight Matter node stubs from inline RMNG `node_details` capability map.
 * Group-response node_details recovery (RMNG map shape).
 */
export function transformGroupNodeDetails(
  groupId: string,
  nodeDetails: Record<string, NodeCapabilityInfo>,
  fabricId?: string
): ESPRMNGMatterNode[] {
  const stubs: ESPRMNGMatterNode[] = [];

  for (const [nodeId, info] of Object.entries(nodeDetails)) {
    const capabilityCtx = resolveRmngNodeCapabilityContext(info);
    if (!capabilityCtx.hasMatter && !capabilityCtx.matterNodeId) {
      continue;
    }
    const rmngNode = createMinimalRmngNode(nodeId, groupId);
    const built = buildMatterNodeFromGroupContext(
      rmngNode,
      capabilityCtx,
      groupId,
      fabricId
    );
    if (built instanceof ESPRMNGMatterNode) {
      stubs.push(built);
    }
  }

  return stubs;
}

/**
 * Builds lightweight Matter node stubs from inline `node_details` for discovery registry seeding.
 */
export function buildMatterStubsFromNodeDetails(
  group: ESPRMNGFabric
): ESPRMNGMatterNode[] {
  const fabricId = group.fabricDetails?.fabric_id;
  const nodeDetails = group.nodeDetails;
  if (!nodeDetails) {
    return [];
  }

  return transformGroupNodeDetails(group.groupId, nodeDetails, fabricId);
}
