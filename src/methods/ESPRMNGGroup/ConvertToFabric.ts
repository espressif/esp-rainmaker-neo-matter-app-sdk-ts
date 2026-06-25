/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGGroup, Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { convertRmngGroupToMatterFabric } from "../../utils/helpers/fabric";

const logger = new Logger("ConvertToFabric");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGGroup {
    /**
     * Converts an existing RMNG group into a Matter fabric.
     * Calls POST /v1/groups/{groupId}/capabilities with `["matter"]` when needed.
     *
     * @returns A fully populated {@link ESPRMNGFabric} instance
     * @throws Error when the group is already a Matter fabric with inline details
     */
    convertToFabric(): Promise<ESPRMNGFabric>;
  }
}

(ESPRMNGGroup.prototype as unknown as {
  convertToFabric(this: ESPRMNGGroup): Promise<ESPRMNGFabric>;
}).convertToFabric = async function (
  this: ESPRMNGGroup
): Promise<ESPRMNGFabric> {
  logger.debug("convertToFabric called", { groupId: this.groupId });
  const fabric = await convertRmngGroupToMatterFabric({
    groupId: this.groupId,
    groupName: this.groupName,
    nodeIds: this.nodeIds,
    subgroups: this.subgroups,
    fabricDetails: (this as ESPRMNGFabric).fabricDetails,
  });
  logger.debug("convertToFabric completed", { groupId: fabric.groupId });
  return fabric;
};
