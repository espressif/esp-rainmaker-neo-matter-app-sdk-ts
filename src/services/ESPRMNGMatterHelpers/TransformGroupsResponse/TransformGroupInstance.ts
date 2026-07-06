/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../../ESPRMNGFabric";
import type { ESPNodeGroupWithExtras } from "../../../types/io/output";
import { toGroupData } from "./TransformFabrics";
import { toFabricInstance } from "./TransformFabricInstance";

/**
 * Maps a raw RMNG group payload to {@link ESPRMNGGroup} or {@link ESPRMNGFabric}.
 */
export function transformGroupInstance(group: ESPNodeGroupWithExtras) {
  if (group.matter) {
    return toFabricInstance(group);
  }

  return new ESPRMNGGroup(toGroupData(group));
}

/**
 * Splits mixed group/fabric lists returned by {@link ESPRMNGUser.getGroups}.
 */
export function partitionGroupsAndFabrics(
  items: Array<ESPRMNGGroup | ESPRMNGFabric>
) {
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
