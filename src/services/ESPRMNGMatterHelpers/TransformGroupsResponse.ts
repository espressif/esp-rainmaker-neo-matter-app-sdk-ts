/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export { toFabricDetails, type ESPRMNGNormalizedFabricDetails } from "./TransformGroupsResponse/TransformFabricDetails";
export {
  toGroupData,
  toGroupNodeDetails,
  toFabricData,
  transformFabrics,
  transformSubgroup,
  type ESPRMNGGroupWireData,
  type ESPRMNGFabricWireData,
} from "./TransformGroupsResponse/TransformFabrics";
export { toFabricInstance } from "./TransformGroupsResponse/TransformFabricInstance";
export {
  transformGroupInstance,
  partitionGroupsAndFabrics,
} from "./TransformGroupsResponse/TransformGroupInstance";
