/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoGroup } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../../ESPRMNeoFabric";
import type { ESPNodeGroupWithExtras } from "../../../types/io/output";
import { toGroupData } from "./TransformFabrics";
import { toFabricInstance } from "./TransformFabricInstance";

/**
 * Maps a raw RMNeo group payload to {@link ESPRMNeoGroup} or {@link ESPRMNeoFabric}.
 */
export function transformGroupInstance(group: ESPNodeGroupWithExtras) {
  if (group.matter) {
    return toFabricInstance(group);
  }

  return new ESPRMNeoGroup(toGroupData(group));
}

/**
 * Splits mixed group/fabric lists returned by `ESPRMNeoUser.getGroups()`.
 */
export function partitionGroupsAndFabrics(
  items: Array<ESPRMNeoGroup | ESPRMNeoFabric>
) {
  const groups: ESPRMNeoGroup[] = [];
  const fabrics: ESPRMNeoFabric[] = [];
  for (const item of items) {
    if (item instanceof ESPRMNeoFabric) {
      fabrics.push(item);
    } else {
      groups.push(item);
    }
  }
  return { groups, fabrics };
}
