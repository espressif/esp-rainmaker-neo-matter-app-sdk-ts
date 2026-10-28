/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  type GroupUserAccessType,
  type NodeCapabilityInfo,
} from "@espressif/rainmaker-neo-base-sdk";
import type { Subgroup } from "@espressif/rainmaker-neo-base-sdk";
import type {
  ESPNodeGroupWithExtras,
  ESPRMNeoMatterCapabilityResponse,
} from "../../../types/io/output";
import {
  toFabricDetails,
  type ESPRMNeoNormalizedFabricDetails,
} from "./TransformFabricDetails";
import { ESPRMNeoFabric } from "../../../ESPRMNeoFabric";

export interface ESPRMNeoSubgroupWireData {
  groupId: string;
  groupName: string;
  parentId?: string;
  nodeIds?: string[];
}

export interface ESPRMNeoGroupWireData {
  groupId: string;
  groupName: string;
  accessType?: GroupUserAccessType;
  nodeIds?: string[];
  subgroups?: ESPRMNeoSubgroupWireData[];
  nodeDetails?: Record<string, NodeCapabilityInfo>;
}

export interface ESPRMNeoFabricWireData extends ESPRMNeoGroupWireData {
  isMatter: true;
  matter?: ESPRMNeoMatterCapabilityResponse;
  fabricDetails?: ESPRMNeoNormalizedFabricDetails;
}

function transformSubgroup(
  subgroup: Subgroup,
  parentGroupId: string
): ESPRMNeoSubgroupWireData {
  return {
    groupId: subgroup.subgroup_id,
    groupName: subgroup.subgroup_name,
    parentId: parentGroupId,
    nodeIds: subgroup.node_ids,
  };
}

/**
 * Maps RMNeo GET /v1/groups payload fields to `ESPRMNeoGroup` constructor input.
 */
export function toGroupData(
  group: ESPNodeGroupWithExtras
): ESPRMNeoGroupWireData {
  return {
    groupId: group.group_id,
    groupName: group.group_name,
    accessType: group.access_type,
    nodeIds: group.node_ids,
    subgroups: group.subgroups?.map((subgroup) =>
      transformSubgroup(subgroup, group.group_id)
    ),
    nodeDetails: toGroupNodeDetails(group),
  };
}

/**
 * Preserves inline RMNeo `node_details` capability map (nodeId → capabilities).
 */
export function toGroupNodeDetails(
  group: Pick<ESPNodeGroupWithExtras, "node_details">
): Record<string, NodeCapabilityInfo> | undefined {
  const details = group.node_details;
  if (!details || Object.keys(details).length === 0) {
    return undefined;
  }
  return details as Record<string, NodeCapabilityInfo>;
}

/**
 * Maps a Matter-capable RMNeo group wire payload to fabric-oriented SDK data.
 */
export function toFabricData(
  group: ESPNodeGroupWithExtras
): ESPRMNeoFabricWireData {
  return {
    ...toGroupData(group),
    isMatter: true,
    matter: group.matter,
    fabricDetails: toFabricDetails(group.matter),
  };
}

/**
 * Builds {@link ESPRMNeoFabric} instances from RMNeo group list entries with inline `matter`.
 */
export function transformFabrics(
  groups?: ESPNodeGroupWithExtras[]
): ESPRMNeoFabric[] {
  if (!groups?.length) {
    return [];
  }

  return groups
    .filter((group) => group.matter != null)
    .map((group) => new ESPRMNeoFabric(toGroupData(group), group.matter));
}

export { transformSubgroup };
