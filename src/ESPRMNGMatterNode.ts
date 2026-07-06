/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Builds an ESP RM Matter CDF node payload from an RMNG node (with endpoints or Matter metadata).
 * ESPRMNGMatterNode extends ESPRMNGNode from the base SDK and adds Matter-specific payload and options.
 */

import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import type { NodeConfig } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodePayload,
  ESPRMNGMatterEndpointInterface,
} from "./types/node";
import type { ESPRMNGMatterNodeDataInterface } from "./types/node/api";
import type { ESPRMNGMatterNodeInterface } from "./types/node";

export type { ESPRMNGMatterEndpointInterface, ESPRMNGMatterClusterId } from "./types/node";

import {
  ESPRMNGMatterNodeType,
  MatterSubscriptionChannelIds,
  RMNG_MATTER_SDK_NODE_IDENTIFIER,
} from "./utils/constants";
import {
  buildESPRMNGMatterNode,
  parseEndpointsFromConfig,
} from "./services/ESPRMNGMatterHelpers/BuildMatterNode";
import { transformMatterNodeDevices } from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/TransformDevice";
import { transformMatterNodeServices } from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/TransformService";
import {
  buildNodeConfig,
  mapMatterNodeData,
} from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/ProcessMatter";
import { hasRegistryStyleEndpoints } from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/mapMatterMetadataToCdf";
import {
  mapRmngNodeData,
  toRmngNode,
} from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/ProcessRmng";
import { extractMatterMetadata, parseMatterNodeType } from "./utils/matterNodeUtils";
import type { ESPRMNGMatterMetadataInterface } from "./types/node/api";

/**
 * Matter node class extending ESPRMNGNode from the base SDK.
 * Adds Matter-specific payload (CDF node shape), endpoints (from config or matterMetadata),
 * and optional matterNodeId for local control.
 */
export class ESPRMNGMatterNode extends ESPRMNGNode implements ESPRMNGMatterNodeInterface {
  /** Matter node ID (hex) from commissioning, for local Matter control. */
  public matterNodeId?: string;
  /** Matter fabric id when known (from group `matter.fabric_id`). */
  public fabricId?: string;
  /** Pure Matter vs RMNG hybrid Matter classification. */
  public nodeType: ESPRMNGMatterNodeType = ESPRMNGMatterNodeType.rmngMatter;
  /** Whether the node is connected to cloud. */
  public isConnected = false;
  /** Updated by Matter local discovery via {@link MatterNodeRegistry}. */
  public isLocallyReachable = false;
  /** Whether this node is a Matter node. */
  public isMatter = true;
  /** CDF-compatible payload for use with app's ESPCDFNode (identifier, devices, connectivityStatus, etc.). */
  public readonly cdfPayload: ESPRMNGMatterNodePayload;
  /** Endpoints with server/client clusters, parsed from config.config.endpoints or matterMetadata.endpoints. */
  public readonly endpoints: ESPRMNGMatterEndpointInterface[];
  /** Matter metadata used to build {@link ESPRMNGMatterDevice} instances. */
  public matterMetadata?: ESPRMNGMatterMetadataInterface;

  /** Subscription channel order for this node (Matter before MQTT). */
  declare subscriptionConfig?: { channelOrder?: string[] };

  constructor(
    config: NodeConfig,
    groupId: string,
    subgroupId?: string,
    matterOptions?: {
      matterNodeId?: string;
      cdfPayload: ESPRMNGMatterNodePayload;
      endpoints?: ESPRMNGMatterEndpointInterface[];
    }
  ) {
    super(config, groupId, subgroupId);
    this.matterNodeId = matterOptions?.matterNodeId;
    this.cdfPayload = matterOptions?.cdfPayload ?? ({} as ESPRMNGMatterNodePayload);
    this.endpoints = matterOptions?.endpoints ?? [];
  }

  /**
   * Creates an {@link ESPRMNGMatterNode} from API node details (`metadata.Matter`).
   * Recommended factory for nodes returned by user/group node list APIs.
   *
   * @param data - Node details including `metadata.Matter`.
   * @param options - Optional build overrides (identifier, groupId, setValue factories).
   * @returns A new {@link ESPRMNGMatterNode} instance.
   */
  static fromMatterMetaData(
    data: ESPRMNGMatterNodeDataInterface | Record<string, unknown>,
    options?: Partial<ESPRMNGMatterNodeBuildOptions> & { groupId?: string }
  ): ESPRMNGMatterNode {
    const cloudNodeData = data as Record<string, unknown>;
    const nodeData = mapRmngNodeData(cloudNodeData);
    const matterMeta = extractMatterMetadata(cloudNodeData);
    const mappedConfig = mapMatterNodeData(cloudNodeData);
    const groupId = options?.groupId ?? nodeData.group_id ?? matterMeta?.group_id ?? "";
    const rmngNode = toRmngNode(
      cloudNodeData,
      mappedConfig === null ? undefined : mappedConfig,
      groupId
    );
    const nodeType = parseMatterNodeType(nodeData.node_type, matterMeta);

    const matterNode = ESPRMNGMatterNode.buildFrom(rmngNode, {
      identifier: options?.identifier ?? RMNG_MATTER_SDK_NODE_IDENTIFIER,
      groupId,
      matterNodeId: nodeData.matter_node_id,
      matterMetadata: matterMeta as ESPRMNGMatterNodeBuildOptions["matterMetadata"],
      isMatterOnlyFallback: nodeType === ESPRMNGMatterNodeType.pureMatter,
      // nodeType resolved here (parseMatterNodeType) is authoritative — pass it
      // so buildFrom sets it once, rather than overwriting after construction.
      nodeType,
      ...options,
    });

    matterNode.fabricId = matterMeta?.group_id ?? groupId;
    matterNode.isConnected = nodeData.status?.connectivity?.connected ?? false;

    return matterNode;
  }

  /**
   * Builds an ESPRMNGMatterNode from an ESPRMNGNode and Matter build options.
   * Uses buildESPRMNGMatterNode internally and returns an instance that extends ESPRMNGNode.
   * Endpoints are parsed from rmngNode.config and options.matterMetadata for cluster/endpoint methods.
   *
   * @internal Low-level construction entry from an already-resolved ESPRMNGNode.
   * Not part of the externally-supported API surface — external consumers should
   * use {@link ESPRMNGMatterNode.fromMatterMetaData}.
   *
   * @param rmngNode - ESPRMNGNode from base SDK.
   * @param options - Build options (identifier, groupId, matterMetadata, etc.).
   * @returns ESPRMNGMatterNode instance.
   */
  static buildFrom(rmngNode: ESPRMNGNode, options: ESPRMNGMatterNodeBuildOptions): ESPRMNGMatterNode {
    const matterMetadata = resolveMatterMetadataForTransform(
      rmngNode.config,
      options.matterMetadata
    );

    let registryNodeConfig = options.registryNodeConfig;
    if (
      !registryNodeConfig &&
      matterMetadata &&
      hasRegistryStyleEndpoints(matterMetadata)
    ) {
      registryNodeConfig = buildNodeConfig(matterMetadata) ?? undefined;
    }

    const buildOptions: ESPRMNGMatterNodeBuildOptions = registryNodeConfig
      ? { ...options, registryNodeConfig }
      : options;

    const payload = buildESPRMNGMatterNode(rmngNode, buildOptions);
    const endpoints = parseEndpointsFromConfig(rmngNode.config, {
      matterMetadata: options.matterMetadata,
    });
    const matterNode = new ESPRMNGMatterNode(rmngNode.config, rmngNode.groupId, rmngNode.subgroupId, {
      matterNodeId: options.matterNodeId,
      cdfPayload: payload,
      endpoints,
    });
    matterNode.matterMetadata = matterMetadata;
    // Single owner for nodeType: an explicit options.nodeType (resolved by
    // fromMatterMetaData via parseMatterNodeType) wins; otherwise derive from the
    // isMatterOnlyFallback hint for direct buildFrom callers.
    matterNode.nodeType =
      options.nodeType ??
      (options.isMatterOnlyFallback
        ? ESPRMNGMatterNodeType.pureMatter
        : ESPRMNGMatterNodeType.rmngMatter);
    matterNode.isMatter = true;
    applyMatterSubscriptionConfig(matterNode);
    transformMatterNodeDevices(
      matterNode,
      matterMetadata,
      registryNodeConfig?.devices
    );
    transformMatterNodeServices(
      matterNode,
      matterMetadata,
      registryNodeConfig?.services
    );
    return matterNode;
  }

  /** Device name from Matter Basic Information cluster (`metadata.Matter.deviceName`). */
  get matterDeviceName(): string | undefined {
    return this.matterMetadata?.deviceName;
  }

  /** Matter device type ID from metadata (`metadata.Matter.deviceType`). */
  get matterDeviceType(): number | undefined {
    return this.matterMetadata?.deviceType;
  }

  /**
   * Returns the CDF payload for passing to the app's ESPCDFNode
   * (e.g. new ESPCDFNode({ ...this.getCDFPayload(), operations })).
   *
   * @returns CDF-compatible payload.
   */
  getCDFPayload(): ESPRMNGMatterNodePayload {
    return this.cdfPayload;
  }
}

function resolveMatterMetadataForTransform(
  config: NodeConfig,
  matterMetadata?: ESPRMNGMatterNodeBuildOptions["matterMetadata"]
): ESPRMNGMatterMetadataInterface | undefined {
  if (matterMetadata && typeof matterMetadata === "object") {
    const recordMeta = matterMetadata as ESPRMNGMatterMetadataInterface;
    if (
      recordMeta.endpoints &&
      typeof recordMeta.endpoints === "object" &&
      !Array.isArray(recordMeta.endpoints)
    ) {
      return recordMeta;
    }
  }

  const configRecord = config as unknown as Record<string, unknown>;
  const inner = (configRecord.config ?? configRecord) as Record<string, unknown>;
  const endpoints = inner.endpoints;
  if (endpoints && typeof endpoints === "object" && !Array.isArray(endpoints)) {
    const info = inner.info as { name?: string } | undefined;
    return {
      deviceName: info?.name,
      endpoints: endpoints as ESPRMNGMatterMetadataInterface["endpoints"],
    };
  }

  return undefined;
}

function applyMatterSubscriptionConfig(node: ESPRMNGMatterNode): void {
  node.subscriptionConfig = {
    channelOrder: [MatterSubscriptionChannelIds.MATTER],
  };
}
