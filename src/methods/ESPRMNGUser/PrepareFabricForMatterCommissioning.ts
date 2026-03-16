/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser, Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { UserValidationErrorMessages } from "../../utils/constants";

const logger = new Logger("PrepareFabricForMatterCommissioning");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Ensures the fabric for the given groupId is available for Matter commissioning.
     * Delegates to getFabricById(groupId).
     *
     * @param groupId - The group/fabric ID to prepare.
     * @returns Promise resolving to ESPRMNGFabric.
     */
    prepareFabricForMatterCommissioning(
      groupId: string
    ): Promise<ESPRMNGFabric>;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).prepareFabricForMatterCommissioning = async function (
  groupId: string
): Promise<ESPRMNGFabric> {
  if (!groupId) {
    throw new Error(
      UserValidationErrorMessages.GROUP_ID_REQUIRED_PREPARE_FABRIC
    );
  }

  logger.debug("prepareFabricForMatterCommissioning called", { groupId });
  const fabric = await (this as unknown as ESPRMNGUser).getFabricById(
    groupId
  );
  logger.debug("prepareFabricForMatterCommissioning completed");
  return fabric;
};
