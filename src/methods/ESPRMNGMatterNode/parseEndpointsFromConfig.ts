/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import type { NodeConfig } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterEndpointInterface,
  ESPRMNGMatterMetadataShape,
} from "../../types/ESPRMNGMatterNode";
import { clusterIdsFromRecord } from "../../utils/helpers/matterNode";
import {
  DEFAULT_ENDPOINT_ID,
  HEX_PREFIX,
  NodeConfigKeys,
  PARSE_RADIX,
} from "../../utils/constants";

const logger = new Logger("parseEndpointsFromConfig");

/**
 * Parses endpoints from RMNG node config (config.config.endpoints) or matterMetadata.endpoints.
 * Used to populate ESPRMNGMatterNode.endpoints for getServerClusters, hasCluster, etc.
 *
 * @param config - Node config or record with config structure.
 * @param options - Optional matterMetadata for pure-Matter fallback.
 * @returns Array of endpoint descriptors with server and client clusters.
 *
 * @example
 * // From RMNG config
 * const endpoints = parseEndpointsFromConfig(node.config);
 *
 * @example
 * // From pure-Matter metadata
 * const endpoints = parseEndpointsFromConfig(undefined, { matterMetadata });
 */
export function parseEndpointsFromConfig(
  config: NodeConfig | Record<string, unknown> | undefined,
  options?: { matterMetadata?: ESPRMNGMatterMetadataShape | Record<string, unknown> }
): ESPRMNGMatterEndpointInterface[] {
  logger.debug("parseEndpointsFromConfig called");

  const endpointsFromConfig = parseEndpointsFromNodeConfig(config);
  if (endpointsFromConfig !== null) {
    logger.debug(
      "parseEndpointsFromConfig completed",
      `${endpointsFromConfig.length} endpoints from config`
    );
    return endpointsFromConfig;
  }

  const endpointsFromMetadata = parseEndpointsFromMatterMetadata(
    options?.matterMetadata as ESPRMNGMatterMetadataShape | undefined
  );
  if (endpointsFromMetadata !== null) {
    logger.debug(
      "parseEndpointsFromConfig completed",
      `${endpointsFromMetadata.length} endpoints from metadata`
    );
    return endpointsFromMetadata;
  }

  logger.debug("parseEndpointsFromConfig completed", "0 endpoints");
  return [];
}

/**
 * Extracts and parses endpoints from config.config.endpoints (RMNG node config shape).
 *
 * @param config - Node config or record with config structure.
 * @returns Parsed endpoints, or null if config has no valid endpoints object.
 */
function parseEndpointsFromNodeConfig(
  config: NodeConfig | Record<string, unknown> | undefined
): ESPRMNGMatterEndpointInterface[] | null {
  const inner =
    config && typeof config === "object"
      ? ((config as Record<string, unknown>)[NodeConfigKeys.CONFIG] ?? config)
      : undefined;
  const endpointsObj =
    inner && typeof inner === "object"
      ? (inner as Record<string, unknown>)[NodeConfigKeys.ENDPOINTS]
      : undefined;

  if (
    !endpointsObj ||
    typeof endpointsObj !== "object" ||
    Array.isArray(endpointsObj)
  ) {
    return null;
  }

  const result: ESPRMNGMatterEndpointInterface[] = [];
  const endpointsRecord = endpointsObj as Record<
    string,
    { clusters?: { servers?: Record<string, unknown>; clients?: Record<string, unknown> } }
  >;

  for (const [endpointKey, endpointValue] of Object.entries(endpointsRecord)) {
    const endpointId = endpointKey.startsWith(HEX_PREFIX)
      ? parseInt(endpointKey, PARSE_RADIX.HEX)
      : parseInt(endpointKey, PARSE_RADIX.DECIMAL);
    if (Number.isNaN(endpointId)) continue;

    const clusters = endpointValue?.clusters;
    const servers = clusters?.[NodeConfigKeys.SERVERS] ?? {};
    const clients = clusters?.[NodeConfigKeys.CLIENTS] ?? {};

    result.push({
      endpointId,
      serverClusters: clusterIdsFromRecord(servers as Record<string, unknown>),
      clientClusters: clusterIdsFromRecord(clients as Record<string, unknown>),
    });
  }

  return result;
}

/**
 * Maps matterMetadata.endpoints array to ESPRMNGMatterEndpointInterface[].
 *
 * @param matterMetadata - Matter metadata with endpoints array.
 * @returns Mapped endpoints, or null if metadata has no valid endpoints.
 */
function parseEndpointsFromMatterMetadata(
  matterMetadata: ESPRMNGMatterMetadataShape | undefined
): ESPRMNGMatterEndpointInterface[] | null {
  if (!matterMetadata?.endpoints || !Array.isArray(matterMetadata.endpoints)) {
    return null;
  }

  type EndpointItem = NonNullable<
    ESPRMNGMatterMetadataShape["endpoints"]
  >[number];

  return matterMetadata.endpoints.map((item: EndpointItem) => ({
    endpointId: item.endpointId ?? DEFAULT_ENDPOINT_ID,
    serverClusters: item.serverClusters ?? [],
    clientClusters: item.clientClusters ?? [],
    deviceType: item.deviceType,
  }));
}
