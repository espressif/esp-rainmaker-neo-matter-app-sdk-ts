/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoGroup, Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { convertRmneoGroupToMatterFabric } from "../../utils/helpers/fabric";

const logger = new Logger("ConvertToFabric");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoGroup {
    /**
     * Converts an existing RMNeo group into a Matter fabric.
     * Calls POST /v1/groups/{groupId}/capabilities with `["matter"]` when needed.
     *
     * @returns A fully populated {@link ESPRMNeoFabric} instance
     * @throws Error when the group is already a Matter fabric with inline details
     */
    convertToFabric(): Promise<ESPRMNeoFabric>;
  }
}

(
  ESPRMNeoGroup.prototype as unknown as {
    convertToFabric(this: ESPRMNeoGroup): Promise<ESPRMNeoFabric>;
  }
).convertToFabric = async function (
  this: ESPRMNeoGroup
): Promise<ESPRMNeoFabric> {
  logger.debug("convertToFabric called", { groupId: this.groupId });
  const fabric = await convertRmneoGroupToMatterFabric({
    groupId: this.groupId,
    groupName: this.groupName,
    nodeIds: this.nodeIds,
    subgroups: this.subgroups,
    fabricDetails: (this as ESPRMNeoFabric).fabricDetails,
  });
  logger.debug("convertToFabric completed", { groupId: fabric.groupId });
  return fabric;
};
