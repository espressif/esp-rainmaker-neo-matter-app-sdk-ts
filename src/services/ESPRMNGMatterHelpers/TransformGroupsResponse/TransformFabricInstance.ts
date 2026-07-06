/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../../ESPRMNGFabric";
import type { ESPNodeGroupWithExtras } from "../../../types/io/output";
import { toGroupData } from "./TransformFabrics";

/**
 * Instantiates {@link ESPRMNGFabric} from a RMNG groups API entry with inline `matter`.
 */
export function toFabricInstance(group: ESPNodeGroupWithExtras): ESPRMNGFabric {
  return new ESPRMNGFabric(toGroupData(group), group.matter);
}
