/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ClusterParamResolver } from "../../../config/cluster.types";
import type { MatterClusterSide as MatterClusterSideType } from "../../../utils/constants";

/** Matter cluster fields on {@link ESPRMNGMatterDeviceParam}. */
export interface MatterDeviceParamFields {
  clusterId?: number;
  clusterType?: MatterClusterSideType;
  endpointId?: number;
  matterAttributeId?: number;
  writeAsCommand?: boolean;
  matterCommandId?: number;
  /** Raw-value → display-label map for enum/mode params (consumed by resolver decode). */
  labels?: Record<string, string>;
  /** Display-label → raw-value map for mode/enum params (consumed by resolver encode). */
  rawModes?: Record<string, number>;
  resolver?: ClusterParamResolver;
}

/** Compiled or raw Matter cluster param produced during node transform. */
export interface MatterMappedParamFields extends MatterDeviceParamFields {
  clusterSide: MatterClusterSideType;
  deviceName: string;
}

function parseHexId(value: string): number | undefined {
  const id = parseInt(value, 16);
  return Number.isNaN(id) ? undefined : id;
}

function formatHexId(id: number): string {
  return `0x${id.toString(16)}`;
}

function parseAttributeIds(attributes?: string[] | null): number[] {
  if (!attributes?.length) {
    return [];
  }

  return attributes
    .map((key) => parseHexId(key))
    .filter((id): id is number => id !== undefined);
}

function clusterType(clusterId: number, side: MatterClusterSideType): string {
  return `${side}:${formatHexId(clusterId)}`;
}

export {
  parseAttributeIds,
  clusterType,
  formatHexId,
  parseHexId,
};
