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
import type { ESPRMNGUser } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodePayload,
  ESPRMNGMatterEndpointInterface,
} from "./types/ESPRMNGMatterNode";

export type { ESPRMNGMatterEndpointInterface, ESPRMNGMatterClusterId } from "./types/ESPRMNGMatterNode";

import { MATTER_LOCAL_TRANSPORT_KEY } from "./utils/constants";
import { buildESPRMNGMatterNode } from "./methods/ESPRMNGMatterNode/buildESPRMNGMatterNode";
import { getConnectivityFromShadow } from "./methods/ESPRMNGMatterNode/getConnectivityFromShadow";
import { parseEndpointsFromConfig } from "./methods/ESPRMNGMatterNode/parseEndpointsFromConfig";
import { buildDevicesFromEndpoints } from "./methods/ESPRMNGMatterNode/buildDevicesFromEndpoints";
import { buildDevicesFromMatterMetadata } from "./methods/ESPRMNGMatterNode/buildDevicesFromMatterMetadata";

export { buildESPRMNGMatterNode, getConnectivityFromShadow, parseEndpointsFromConfig };
export { buildDevicesFromEndpoints, buildDevicesFromMatterMetadata };
export { MATTER_LOCAL_TRANSPORT_KEY };

/**
 * Matter node class extending ESPRMNGNode from the base SDK.
 * Adds Matter-specific payload (CDF node shape), endpoints (from config or matterMetadata),
 * and optional matterNodeId for local control.
 */
export class ESPRMNGMatterNode extends ESPRMNGNode {
  /** Matter node ID (hex) from commissioning, for local Matter control. */
  public matterNodeId?: string;
  /** CDF-compatible payload for use with app's ESPCDFNode (identifier, devices, connectivityStatus, etc.). */
  public readonly cdfPayload: ESPRMNGMatterNodePayload;
  /** Endpoints with server/client clusters, parsed from config.config.endpoints or matterMetadata.endpoints. */
  public readonly endpoints: ESPRMNGMatterEndpointInterface[];

  constructor(
    config: NodeConfig,
    groupId: string,
    subgroupId?: string,
    user?: ESPRMNGUser,
    matterOptions?: {
      matterNodeId?: string;
      cdfPayload: ESPRMNGMatterNodePayload;
      endpoints?: ESPRMNGMatterEndpointInterface[];
    }
  ) {
    super(config, groupId, subgroupId, user);
    this.matterNodeId = matterOptions?.matterNodeId;
    this.cdfPayload = matterOptions?.cdfPayload ?? ({} as ESPRMNGMatterNodePayload);
    this.endpoints = matterOptions?.endpoints ?? [];
  }

  /**
   * Builds an ESPRMNGMatterNode from an ESPRMNGNode and Matter build options.
   * Uses buildESPRMNGMatterNode internally and returns an instance that extends ESPRMNGNode.
   * Endpoints are parsed from rmngNode.config and options.matterMetadata for cluster/endpoint methods.
   *
   * @param rmngNode - ESPRMNGNode from base SDK.
   * @param options - Build options (identifier, groupId, matterMetadata, etc.).
   * @returns ESPRMNGMatterNode instance.
   */
  static buildFrom(rmngNode: ESPRMNGNode, options: ESPRMNGMatterNodeBuildOptions): ESPRMNGMatterNode {
    const payload = buildESPRMNGMatterNode(rmngNode, options);
    const user = (rmngNode as unknown as { user?: ESPRMNGUser }).user;
    const endpoints = parseEndpointsFromConfig(rmngNode.config, {
      matterMetadata: options.matterMetadata,
    });
    return new ESPRMNGMatterNode(rmngNode.config, rmngNode.groupId, rmngNode.subgroupId, user, {
      matterNodeId: options.matterNodeId,
      cdfPayload: payload,
      endpoints,
    });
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
