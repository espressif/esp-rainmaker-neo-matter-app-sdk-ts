/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../../ESPRMNeoFabric";
import type { ESPNodeGroupWithExtras } from "../../../types/io/output";
import { toGroupData } from "./TransformFabrics";

/**
 * Instantiates {@link ESPRMNeoFabric} from a RMNeo groups API entry with inline `matter`.
 */
export function toFabricInstance(
  group: ESPNodeGroupWithExtras
): ESPRMNeoFabric {
  return new ESPRMNeoFabric(toGroupData(group), group.matter);
}
