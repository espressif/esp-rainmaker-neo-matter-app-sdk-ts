/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ClusterConfigMap, ClusterRegistryEntry } from "./cluster.types";

let clusterRegistry: ClusterConfigMap = {};

/**
 * Registers or replaces Matter cluster param compilers supplied by the app adaptor.
 * @param config - Cluster registry keyed by hex cluster id (e.g. `"0x54"`).
 */
export function registerClusterConfig(config: ClusterConfigMap): void {
  clusterRegistry = { ...clusterRegistry, ...config };
}

/**
 * Replaces the entire Matter cluster registry (used in tests).
 * @param config - Cluster registry keyed by hex cluster id.
 */
export function setClusterConfig(config: ClusterConfigMap): void {
  clusterRegistry = { ...config };
}

/**
 * Returns the active cluster registry (read-only copy).
 * @returns Registered cluster config map.
 */
export function getClusterConfig(): ClusterConfigMap {
  return { ...clusterRegistry };
}

/**
 * Clears all registered cluster compilers.
 */
export function clearClusterConfig(): void {
  clusterRegistry = {};
}

/**
 * Looks up a registered cluster entry by numeric cluster id.
 * @param clusterId - Matter cluster id.
 * @returns Registry entry when supported, otherwise `undefined`.
 */
export function getClusterRegistryEntry(
  clusterId: number
): ClusterRegistryEntry | undefined {
  return clusterRegistry[`0x${clusterId.toString(16)}`];
}

/**
 * Encodes a UI param value by looking up the cluster registry (no param instance).
 * @param clusterId - Matter cluster id.
 * @param paramName - Compiled param name from cluster config.
 * @param uiValue - Selected UI value.
 * @param rawModes - UI value to Matter value map from compiled param.
 * @returns Encoded Matter value, or the original UI value when no mapping exists.
 */
export function encodeClusterParamValue(
  clusterId: number,
  paramName: string,
  uiValue: string,
  rawModes?: Record<string, number>
): unknown {
  const entry = getClusterRegistryEntry(clusterId);
  const paramDef = entry?.params.find((param) => param.name === paramName);
  const encoded = paramDef?.resolver?.encodeValue(uiValue, rawModes);
  return encoded ?? uiValue;
}
