/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterNodeParam } from "../../types/node";
import {
  CDFParamProperties,
  HEX_PREFIX,
  MatterClusterType,
  MatterEndpointKeys,
  NodeConfigKeys,
  PARSE_RADIX,
} from "../constants";

function asClusterRecord(
  value: unknown
): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * Server clusters for one endpoint — swagger `c.s` or legacy `clusters.servers`.
 */
export function getEndpointServerClusters(
  epData: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!epData) {
    return undefined;
  }

  const compressedClusters = asClusterRecord(epData[MatterEndpointKeys.CLUSTERS]);
  const compressedServers = asClusterRecord(
    compressedClusters?.[MatterEndpointKeys.SERVERS]
  );
  if (compressedServers) {
    return compressedServers;
  }

  const expandedClusters = asClusterRecord(epData[NodeConfigKeys.CLUSTERS]);
  return asClusterRecord(expandedClusters?.[NodeConfigKeys.SERVERS]);
}

/**
 * Client clusters for one endpoint — swagger `c.c` or legacy `clusters.clients`.
 */
export function getEndpointClientClusters(
  epData: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!epData) {
    return undefined;
  }

  const compressedClusters = asClusterRecord(epData[MatterEndpointKeys.CLUSTERS]);
  const compressedClients = asClusterRecord(
    compressedClusters?.[MatterEndpointKeys.CLIENTS]
  );
  if (compressedClients) {
    return compressedClients;
  }

  const expandedClusters = asClusterRecord(epData[NodeConfigKeys.CLUSTERS]);
  return asClusterRecord(expandedClusters?.[NodeConfigKeys.CLIENTS]);
}

/**
 * Parses swagger `dt` (hex string or array of hex strings) to a numeric device type.
 */
export function parseEndpointDeviceType(
  epData: Record<string, unknown> | undefined
): number | undefined {
  if (!epData) {
    return undefined;
  }

  const rawDt = epData[MatterEndpointKeys.DEVICE_TYPE];
  const dt = Array.isArray(rawDt) ? rawDt[0] : rawDt;
  if (typeof dt !== "string" || dt.length === 0) {
    return undefined;
  }

  const parsed = dt.startsWith(HEX_PREFIX)
    ? parseInt(dt, PARSE_RADIX.HEX)
    : parseInt(dt, PARSE_RADIX.DECIMAL);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * Parses cluster IDs from an object keyed by hex or decimal cluster id.
 *
 * @param rec - Record with keys as hex (0x) or decimal cluster IDs.
 * @returns Array of numeric cluster IDs.
 */
export function clusterIdsFromRecord(rec: Record<string, unknown>): number[] {
  return Object.keys(rec).map((key) =>
    key.startsWith(HEX_PREFIX) ? parseInt(key, PARSE_RADIX.HEX) : parseInt(key, PARSE_RADIX.DECIMAL)
  );
}

/** Endpoint shape with optional cluster lists (used by MatterNode helpers). */
export interface EndpointWithClusters {
  endpointId: number;
  serverClusters?: number[];
  clientClusters?: number[];
}

/**
 * Returns the cluster list for an endpoint by type (server or client).
 *
 * @param endpoints - Array of endpoints with cluster data.
 * @param endpointId - Endpoint ID to look up.
 * @param clusterType - "server" or "client".
 * @returns Array of cluster IDs, or empty array if endpoint not found or no clusters.
 */
export function getClustersForEndpoint(
  endpoints: EndpointWithClusters[],
  endpointId: number,
  clusterType: "server" | "client"
): number[] {
  const endpoint = endpoints.find((ep) => ep.endpointId === endpointId);
  const list =
    clusterType === MatterClusterType.SERVER
      ? endpoint?.serverClusters
      : endpoint?.clientClusters;
  return list ?? [];
}

/**
 * Finds the first endpoint that supports the given cluster.
 *
 * @param endpoints - Array of endpoints with cluster data.
 * @param clusterId - Cluster ID to find.
 * @param clusterType - "server" or "client".
 * @returns The endpoint, or undefined if none support the cluster.
 */
export function findEndpointWithCluster<T extends EndpointWithClusters>(
  endpoints: T[],
  clusterId: number,
  clusterType: "server" | "client"
): T | undefined {
  return endpoints.find((ep) => {
    const list =
      clusterType === MatterClusterType.SERVER
        ? ep.serverClusters
        : ep.clientClusters;
    return list?.includes(clusterId) ?? false;
  });
}

/**
 * Creates a simple CDF param descriptor for pure-Matter fallback (no cluster/attribute mapping).
 *
 * @param name - RMNG param name (e.g. Power, Brightness).
 * @param paramType - CDF param type (e.g. esp.param.power).
 * @param dataType - Data type (bool, int).
 * @param value - Cached value from storedParams.
 * @param setValue - setValue operation.
 * @param bounds - Optional min/max bounds for int params.
 * @returns CDF param descriptor.
 */
export function createSimpleCdfParam(
  name: string,
  paramType: string,
  dataType: string,
  value: unknown,
  setValue: (value: unknown) => Promise<void>,
  bounds?: { min: number; max: number }
): ESPRMNGMatterNodeParam {
  return {
    name,
    type: paramType,
    value,
    dataType,
    bounds: bounds ?? {},
    operations: { setValue },
    _raw: {},
  };
}

/**
 * Creates a CDF param descriptor for Matter attribute mapping.
 *
 * @param name - RMNG param name (e.g. Power, Brightness).
 * @param paramType - CDF param type (e.g. esp.param.power).
 * @param dataType - Data type (bool, int).
 * @param uiType - UI type (esp.ui.toggle, esp.ui.slider).
 * @param value - Cached value from storedParams.
 * @param clusterId - Matter cluster ID.
 * @param attributeId - Matter attribute ID within cluster.
 * @param setValue - setValue operation.
 * @param bounds - Optional min/max bounds for int params.
 * @returns CDF param descriptor.
 */
export function createCdfParamConfig(
  name: string,
  paramType: string,
  dataType: string,
  uiType: string,
  value: unknown,
  clusterId: number,
  attributeId: number,
  setValue: (value: unknown) => Promise<void>,
  bounds?: { min: number; max: number }
): ESPRMNGMatterNodeParam {
  return {
    name,
    type: paramType,
    value,
    dataType,
    properties: [...CDFParamProperties],
    bounds: bounds ?? {},
    uiType,
    operations: { setValue },
    _raw: { cluster: clusterId, attribute: attributeId },
  };
}
