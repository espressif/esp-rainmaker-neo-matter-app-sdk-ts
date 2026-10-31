/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export {
  toFabricDetails,
  type ESPRMNeoNormalizedFabricDetails,
} from "./TransformGroupsResponse/TransformFabricDetails";
export {
  toGroupData,
  toGroupNodeDetails,
  toFabricData,
  transformFabrics,
  transformSubgroup,
  type ESPRMNeoGroupWireData,
  type ESPRMNeoFabricWireData,
} from "./TransformGroupsResponse/TransformFabrics";
export { toFabricInstance } from "./TransformGroupsResponse/TransformFabricInstance";
export {
  transformGroupInstance,
  partitionGroupsAndFabrics,
} from "./TransformGroupsResponse/TransformGroupInstance";
