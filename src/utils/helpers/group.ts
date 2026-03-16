/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGGroup,
  ESPRMNGSubgroup,
} from "@espressif/rmng-base-sdk";
import type { Subgroup } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type { ESPNodeGroupWithExtras } from "../../types/output";

/**
 * Transforms a raw subgroup into an ESPRMNGSubgroup.
 *
 * @param subgroup - Raw subgroup from API.
 * @param parentGroupId - Parent group id.
 * @returns ESPRMNGSubgroup instance.
 */
export function transformSubgroup(
  subgroup: Subgroup,
  parentGroupId: string
): ESPRMNGSubgroup {
  return new ESPRMNGSubgroup(
    {
      subgroupId: subgroup.subgroup_id,
      subgroupName: subgroup.subgroup_name,
      nodeIds: subgroup.node_ids,
    },
    parentGroupId
  );
}

/**
 * Transforms a raw group (with optional Matter details) into ESPRMNGGroup or ESPRMNGFabric.
 *
 * @param group - Raw group from API, possibly with node_details and matter.
 * @returns ESPRMNGGroup or ESPRMNGFabric when Matter capability is present.
 */
export function transformGroup(
  group: ESPNodeGroupWithExtras
): ESPRMNGGroup | ESPRMNGFabric {
  const groupData = {
    groupId: group.group_id,
    groupName: group.group_name,
    nodeIds: group.node_ids,
    subgroups: group.subgroups?.map((s) =>
      transformSubgroup(s, group.group_id)
    ),
    nodeDetails: group.node_details,
  };
  const matterDetails = group.matter;
  if (matterDetails) {
    return new ESPRMNGFabric(groupData, matterDetails);
  }
  return new ESPRMNGGroup(groupData);
}

/**
 * Partitions a mixed list of groups and fabrics into separate arrays.
 * Items are classified by instanceof ESPRMNGFabric.
 *
 * @param items - Array of ESPRMNGGroup or ESPRMNGFabric (e.g. from getGroups()).
 * @returns Object with groups (plain groups) and fabrics (Matter-capable fabrics).
 */
export function partitionGroupsAndFabrics(
  items: (ESPRMNGGroup | ESPRMNGFabric)[]
): { groups: ESPRMNGGroup[]; fabrics: ESPRMNGFabric[] } {
  const groups: ESPRMNGGroup[] = [];
  const fabrics: ESPRMNGFabric[] = [];
  for (const item of items) {
    if (item instanceof ESPRMNGFabric) {
      fabrics.push(item);
    } else {
      groups.push(item);
    }
  }
  return { groups, fabrics };
}
