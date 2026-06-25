/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterMetadataInterface } from "./api";
import { ESPRMNGMatterNodeType } from "../../utils/constants";

/**
 * Matter endpoint descriptor for cluster/endpoint methods on ESPRMNGMatterNode.
 * Populated from config.config.endpoints (RMNG) or matterMetadata.endpoints (pure-Matter).
 */
export interface ESPRMNGMatterEndpointInterface {
  endpointId: number;
  serverClusters?: number[];
  clientClusters?: number[];
  deviceType?: number;
}

/** Standard Matter cluster IDs for use with hasCluster/getEndpointWithCluster (aligned with MatterClusterId in utils/constants). */
export const ESPRMNGMatterClusterId = {
  ON_OFF: 6,
  LEVEL_CONTROL: 8,
  COLOR_CONTROL: 768,
  TEMPERATURE_MEASUREMENT: 1026,
} as const;
export type ESPRMNGMatterClusterId = (typeof ESPRMNGMatterClusterId)[keyof typeof ESPRMNGMatterClusterId];

/**
 * Interface for {@link ESPRMNGMatterNode} — extends base node with Matter-specific data.
 */
interface ESPRMNGMatterNodeInterface {
  /** RMNG node ID (cloud identifier). */
  nodeId: string;

  /** Matter Node ID (64-bit hex string, used for local control). */
  matterNodeId?: string;

  /** Fabric / group ID this node belongs to. */
  fabricId?: string;

  /** Pure Matter vs RMNG hybrid Matter classification. */
  nodeType: ESPRMNGMatterNodeType;

  /** Device name from Matter Basic Information cluster. */
  matterDeviceName?: string;

  /** Matter device type ID. */
  matterDeviceType?: number;

  /** Whether the node is connected to cloud. */
  isConnected: boolean;

  /** Whether the node is reachable locally via Matter. */
  isLocallyReachable: boolean;

  /** Parsed Matter endpoints. */
  endpoints: ESPRMNGMatterEndpointInterface[];

  /** Raw Matter metadata from API. */
  matterMetadata?: ESPRMNGMatterMetadataInterface;

  /** Whether this node is a Matter node. */
  isMatter: boolean;

  /** Per-node subscription channel order override (Matter first). */
  subscriptionConfig?: { channelOrder?: string[] };
}

export { ESPRMNGMatterNodeType };
export type { ESPRMNGMatterNodeInterface };
export type { ESPRMNGMatterStoredNodeRecord } from "./stored";
export * from "./build";
