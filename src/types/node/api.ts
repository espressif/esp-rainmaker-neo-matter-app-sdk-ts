/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterNodeConfigShape } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/ProcessMatter";

/**
 * Matter metadata from groups API, discovery, or persisted node_details.
 * Keys are hex endpoint IDs ("0x0", "0x1"), values contain cluster info.
 */
export interface ESPRMNGMatterMetadataInterface {
  deviceName?: string;
  deviceType?: number;
  /** Group/Fabric ID. */
  group_id?: string;
  /** When false, node is pure Matter. */
  isRainmaker?: boolean;
  endpoints?: Record<
    string,
    {
      clusters?: {
        servers?: Record<string, { attributes?: string[] | null }>;
        clients?: Record<string, { attributes?: string[] | null }>;
      };
    }
  >;
}

/**
 * Raw API node details used as input to {@link ESPRMNGMatterNode.fromMatterMetaData}.
 * Accepts `metadata.Matter` and RMNG group node_details shapes.
 */
interface ESPRMNGMatterNodeDataInterface {
  /** RMNG / cloud node ID. */
  id?: string;

  /** Node ID alias. */
  node_id?: string;

  /** Node type: `"pure_matter"` or hybrid RMNG Matter. */
  node_type?: string;

  /** Indicates if this is a Matter node. */
  is_matter?: boolean;

  /** Role of the user. */
  role?: string;

  /** Primary user flag. */
  primary?: boolean;

  /** Connectivity status. */
  status?: {
    connectivity?: {
      connected?: boolean;
    };
  };

  /** Node metadata; Matter data lives at `metadata.Matter`. */
  metadata?: {
    Matter?: ESPRMNGMatterMetadataInterface;
    matter?: ESPRMNGMatterMetadataInterface;
    [key: string]: unknown;
  };

  /** Built from `metadata.Matter` for Matter nodes. */
  nodeConfig?: ESPRMNGMatterNodeConfigShape;

  /** Live param values keyed by device name. */
  params?: Record<string, Record<string, unknown>>;

  /** Node tags from API. */
  tags?: string[];

  /** Matter node ID (64-bit hex) from API `matter_node_id`. */
  matter_node_id?: string;

  /** Mapping timestamp. */
  mapping_timestamp?: number;
}

export type { ESPRMNGMatterNodeDataInterface };
