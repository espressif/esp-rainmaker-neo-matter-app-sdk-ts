/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoUser, Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { UserValidationErrorMessages } from "../../utils/constants";

const logger = new Logger("PrepareFabricForMatterCommissioning");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoUser {
    /**
     * Ensures the fabric for the given groupId is available for Matter commissioning.
     * Delegates to getFabricById(groupId).
     *
     * @param groupId - The group/fabric ID to prepare.
     * @returns Promise resolving to ESPRMNeoFabric.
     */
    prepareFabricForMatterCommissioning(
      groupId: string
    ): Promise<ESPRMNeoFabric>;
  }
}

(
  ESPRMNeoUser.prototype as unknown as Record<string, unknown>
).prepareFabricForMatterCommissioning = async function (
  groupId: string
): Promise<ESPRMNeoFabric> {
  if (!groupId) {
    throw new Error(
      UserValidationErrorMessages.GROUP_ID_REQUIRED_PREPARE_FABRIC
    );
  }

  logger.debug("prepareFabricForMatterCommissioning called", { groupId });
  const fabric = await (this as unknown as ESPRMNeoUser).getFabricById(groupId);
  logger.debug("prepareFabricForMatterCommissioning completed");
  return fabric;
};
