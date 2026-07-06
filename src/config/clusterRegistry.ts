/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ClusterConfigMap,
  ClusterRegistryEntry,
} from "./cluster.types";

let clusterRegistry: ClusterConfigMap = {};

/** Registers or replaces Matter cluster param compilers supplied by the app adaptor. */
export function registerClusterConfig(config: ClusterConfigMap): void {
  clusterRegistry = { ...clusterRegistry, ...config };
}

/** Replaces the entire Matter cluster registry (used in tests). */
export function setClusterConfig(config: ClusterConfigMap): void {
  clusterRegistry = { ...config };
}

/** Returns the active cluster registry (read-only copy). */
export function getClusterConfig(): ClusterConfigMap {
  return { ...clusterRegistry };
}

/** Clears all registered cluster compilers. */
export function clearClusterConfig(): void {
  clusterRegistry = {};
}

/** Looks up a registered cluster entry by numeric cluster id. */
export function getClusterRegistryEntry(
  clusterId: number
): ClusterRegistryEntry | undefined {
  return clusterRegistry[`0x${clusterId.toString(16)}`];
}

/** Encodes a UI param value by looking up the cluster registry (no param instance). */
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
