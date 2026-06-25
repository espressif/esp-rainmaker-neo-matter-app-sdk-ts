/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  type GroupUserAccessType,
  type NodeCapabilityInfo,
} from "@espressif/rmng-base-sdk";
import type { Subgroup } from "@espressif/rmng-base-sdk";
import type { ESPNodeGroupWithExtras } from "../../../types/io/output";
import { toFabricDetails, type ESPRMNGNormalizedFabricDetails } from "./TransformFabricDetails";
import type { ESPRMNGMatterCapabilityResponse } from "../../../types/io/output";
import { ESPRMNGFabric } from "../../../ESPRMNGFabric";

export interface ESPRMNGSubgroupWireData {
  groupId: string;
  groupName: string;
  parentId?: string;
  nodeIds?: string[];
}

export interface ESPRMNGGroupWireData {
  groupId: string;
  groupName: string;
  accessType?: GroupUserAccessType;
  nodeIds?: string[];
  subgroups?: ESPRMNGSubgroupWireData[];
  nodeDetails?: Record<string, NodeCapabilityInfo>;
}

export interface ESPRMNGFabricWireData extends ESPRMNGGroupWireData {
  isMatter: true;
  matter?: ESPRMNGMatterCapabilityResponse;
  fabricDetails?: ESPRMNGNormalizedFabricDetails;
}

function transformSubgroup(
  subgroup: Subgroup,
  parentGroupId: string
): ESPRMNGSubgroupWireData {
  return {
    groupId: subgroup.subgroup_id,
    groupName: subgroup.subgroup_name,
    parentId: parentGroupId,
    nodeIds: subgroup.node_ids,
  };
}

/**
 * Maps RMNG GET /v1/groups payload fields to {@link ESPRMNGGroup} constructor input.
 */
export function toGroupData(group: ESPNodeGroupWithExtras): ESPRMNGGroupWireData {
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
 * Preserves inline RMNG `node_details` capability map (nodeId → capabilities).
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
 * Maps a Matter-capable RMNG group wire payload to fabric-oriented SDK data.
 */
export function toFabricData(group: ESPNodeGroupWithExtras): ESPRMNGFabricWireData {
  return {
    ...toGroupData(group),
    isMatter: true,
    matter: group.matter,
    fabricDetails: toFabricDetails(group.matter),
  };
}

/**
 * Builds {@link ESPRMNGFabric} instances from RMNG group list entries with inline `matter`.
 */
export function transformFabrics(
  groups?: ESPNodeGroupWithExtras[]
): ESPRMNGFabric[] {
  if (!groups?.length) {
    return [];
  }

  return groups
    .filter((group) => group.matter != null)
    .map((group) => new ESPRMNGFabric(toGroupData(group), group.matter));
}

export { transformSubgroup };
