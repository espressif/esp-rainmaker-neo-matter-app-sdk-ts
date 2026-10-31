/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger, type ESPRMNeoNode } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import type { ESPRMNeoMatterNodeContext } from "../../types/node";
import {
  collectMatterHexOwners,
  isMatterHexAliasOfRainmakerThing,
  isRmneoHybridMatterCapability,
  isRmneoPureMatterCapability,
  resolveRmneoNodeCapabilityContext,
  type RmneoNodeCapabilityContext,
} from "../../services/ESPRMNeoMatterHelpers/nodeCapabilities";
import { fetchNodeConfig } from "../../services/ESPRMNeoMatterHelpers/NodeConfigHelpers";
import { isDerivedNodeConfig } from "../../services/ESPRMNeoMatterHelpers/DerivedNodeModel";
import type { DerivedNodeConfig } from "../../mapping/raise";
import {
  registerMatterNode,
  type MatterLinkedNode,
} from "../../services/ESPRMNeoMatterHelpers/MatterNodeRegistry";
import { deriveMatterNodeIdFromThingName } from "../../utils/helpers/matterNodeId";
import {
  ESPRMNeoMatterNodeType,
  MATTER_NODE_CONFIG_DATA_MODEL,
} from "../../utils/constants";

const logger = new Logger("GetNodesWithDetails");

/** Options forwarded to base `getNode` for hybrid/RMNeo nodes. */
export interface GetNodesWithDetailsOptions {
  cache?: boolean;
}

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Resolves every node in this fabric to a live SDK instance:
     * pure Matter nodes (capability `["matter"]` without `rmng`) become
     * {@link ESPRMNeoMatterNode} built from the cloud node config (or a
     * minimal fallback when no config was written yet); everything else goes
     * through the ordinary base `getNode` path — a hybrid keeps its RainMaker
     * device model and gains only its Matter operational id, so LAN discovery
     * can resolve it. Matter-hex aliases of hybrid things are skipped so a
     * hybrid never appears twice.
     *
     * A node that fails to resolve is dropped with a warning — display never
     * hard-fails on one bad node.
     */
    getNodesWithDetails(
      options?: GetNodesWithDetailsOptions
    ): Promise<(ESPRMNeoNode | ESPRMNeoMatterNode)[]>;

    /** Single-node variant of {@link ESPRMNeoFabric.getNodesWithDetails}. */
    getNodeDetails(
      nodeId: string,
      options?: GetNodesWithDetailsOptions
    ): Promise<ESPRMNeoNode | ESPRMNeoMatterNode>;
  }
}

function matterNodeContext(
  fabric: ESPRMNeoFabric,
  nodeId: string,
  ctx: RmneoNodeCapabilityContext
): ESPRMNeoMatterNodeContext {
  return {
    nodeId,
    groupId: fabric.groupId,
    matterNodeId: ctx.matterNodeId ?? deriveMatterNodeIdFromThingName(nodeId),
    fabricId: fabric.fabricDetails?.fabric_id,
    nodeType: ESPRMNeoMatterNodeType.pureMatter,
  };
}

type MatterNodeConfigPayload = Parameters<
  typeof ESPRMNeoMatterNode.fromNodeConfig
>[0];

/**
 * Whether a fetched node config is a pure Matter one carrying its endpoint
 * topology. `data_model` is the contractual discriminator; `endpoints` is what
 * the device model is actually built from, and the base `NodeConfigAPI` type
 * does not declare it, hence the widening here.
 */
function isPureMatterNodeConfig(
  config: unknown
): config is MatterNodeConfigPayload {
  const candidate = config as
    | { data_model?: string; endpoints?: unknown }
    | null
    | undefined;
  return (
    candidate?.data_model === MATTER_NODE_CONFIG_DATA_MODEL &&
    candidate.endpoints != null
  );
}

/** Whether a fetched config declares the Matter data model at all. */
function declaresMatterDataModel(config: unknown): boolean {
  return (
    (config as { data_model?: string } | null | undefined)?.data_model ===
    MATTER_NODE_CONFIG_DATA_MODEL
  );
}

/** Builds the Matter node from an already-fetched config (or an empty one). */
function buildPureMatterNode(
  fabric: ESPRMNeoFabric,
  nodeId: string,
  ctx: RmneoNodeCapabilityContext,
  config: MatterNodeConfigPayload | DerivedNodeConfig | null
): ESPRMNeoMatterNode {
  const context = matterNodeContext(fabric, nodeId, ctx);
  // No config written yet (pre-first-PUT): minimal identity-only node so the
  // app can still render and offer removal.
  let node: ESPRMNeoMatterNode;
  if (!config) {
    node = ESPRMNeoMatterNode.fromMatterMetadata({}, context);
  } else if (isDerivedNodeConfig(config)) {
    node = ESPRMNeoMatterNode.fromDerivedNodeConfig(config, context);
  } else {
    node = ESPRMNeoMatterNode.fromNodeConfig(config, context);
  }
  registerMatterNode(node);
  return node;
}

async function resolvePureMatterNode(
  fabric: ESPRMNeoFabric,
  nodeId: string,
  ctx: RmneoNodeCapabilityContext
): Promise<ESPRMNeoMatterNode> {
  return buildPureMatterNode(
    fabric,
    nodeId,
    ctx,
    await fetchNodeConfig(fabric, nodeId)
  );
}

/**
 * Carries a hybrid's Matter operational id onto its base node instance.
 *
 * A hybrid publishes its own RainMaker config, so it must keep the base device
 * model and control path — but it is still a node on the fabric, and the cloud
 * already names its operational id under
 * `node_details[nodeId].capability_details.matter.matter_node_id`. Dropping it
 * here left mDNS hits with nothing to resolve to, so a hybrid was never
 * reachable over the LAN. Registering it makes `setMatterNodeLocalTransport`
 * able to attach `matter_local`.
 */
function attachHybridMatterIdentity(
  node: ESPRMNeoNode,
  nodeId: string,
  ctx: RmneoNodeCapabilityContext
): ESPRMNeoNode {
  if (!ctx.matterNodeId || !isRmneoHybridMatterCapability(ctx, nodeId)) {
    return node;
  }
  const linked = node as MatterLinkedNode;
  linked.matterNodeId = ctx.matterNodeId;
  registerMatterNode(linked);
  return node;
}

async function resolveFabricNode(
  fabric: ESPRMNeoFabric,
  nodeId: string,
  options?: GetNodesWithDetailsOptions
): Promise<ESPRMNeoNode | ESPRMNeoMatterNode> {
  const ctx = resolveRmneoNodeCapabilityContext(fabric.nodeDetails?.[nodeId]);
  // Capability check MUST precede base getNode: a pure node's /config returns
  // a Matter-shaped body (or 500) that the base parser would throw on.
  if (isRmneoPureMatterCapability(ctx, nodeId)) {
    return resolvePureMatterNode(fabric, nodeId, ctx);
  }

  const baseNode = await fabric.getNode(nodeId, options);

  // `node_details` is the cloud's own capability map, but it is not guaranteed
  // to be populated for a node the user just commissioned, and when it is
  // missing the check above cannot fire. The base node is then the only result
  // — and for a Matter node that means no devices at all, because a pure Matter
  // config describes `endpoints`, never `devices`, so nothing renders.
  //
  // `NodeConfig.data_model` is the contractual per-node discriminator
  // ("matter" vs "default"). The base node already carries the config it was
  // built from, so re-dispatch on it here and rebuild — no extra request.
  const baseConfig = (baseNode as { config?: unknown }).config;
  if (isDerivedNodeConfig(baseConfig)) {
    // Derived RainMaker config of a Matter-commissioned node: control rides
    // the fabric, not a shadow, so it is a Matter node however it was fetched.
    return buildPureMatterNode(fabric, nodeId, ctx, baseConfig);
  }
  if (isPureMatterNodeConfig(baseConfig)) {
    return buildPureMatterNode(fabric, nodeId, ctx, baseConfig);
  }
  if (declaresMatterDataModel(baseConfig)) {
    // Matter node whose config carries no endpoints yet (pre-first-PUT): the
    // identity-only node beats a device-less base one, so it is still
    // recognised as Matter and can be rendered and removed.
    return buildPureMatterNode(fabric, nodeId, ctx, null);
  }
  return attachHybridMatterIdentity(baseNode, nodeId, ctx);
}

ESPRMNeoFabric.prototype.getNodesWithDetails = async function (
  options?: GetNodesWithDetailsOptions
): Promise<(ESPRMNeoNode | ESPRMNeoMatterNode)[]> {
  const nodeIds = this.nodeIds ?? [];
  const matterHexOwners = collectMatterHexOwners(this.nodeDetails);

  const settled = await Promise.all(
    nodeIds.map(async (nodeId) => {
      if (isMatterHexAliasOfRainmakerThing(nodeId, matterHexOwners)) {
        return null;
      }
      try {
        return await resolveFabricNode(this, nodeId, options);
      } catch (error) {
        logger.warn("failed to resolve fabric node; skipping", {
          nodeId,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      }
    })
  );

  return settled.filter(
    (node): node is ESPRMNeoNode | ESPRMNeoMatterNode => node != null
  );
};

ESPRMNeoFabric.prototype.getNodeDetails = async function (
  nodeId: string,
  options?: GetNodesWithDetailsOptions
): Promise<ESPRMNeoNode | ESPRMNeoMatterNode> {
  return resolveFabricNode(this, nodeId, options);
};
