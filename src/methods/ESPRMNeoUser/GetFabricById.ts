/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoUser, Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { UserValidationErrorMessages } from "../../utils/constants";
import {
  fabricFromGroup,
  createLightweightFabric,
} from "../../utils/helpers/fabric";
const logger = new Logger("GetFabricById");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoUser {
    /**
     * Returns an ESPRMNeoFabric for the given groupId.
     * Tries cached groups first via getGroups(); if not found or getGroups fails,
     * returns a lightweight fabric with the given groupId (no network call).
     *
     * @param groupId - The group/fabric ID to look up.
     * @returns Promise resolving to ESPRMNeoFabric.
     */
    getFabricById(groupId: string): Promise<ESPRMNeoFabric>;
  }
}

(ESPRMNeoUser.prototype as unknown as Record<string, unknown>).getFabricById =
  async function (groupId: string): Promise<ESPRMNeoFabric> {
    if (!groupId) {
      throw new Error(
        UserValidationErrorMessages.GROUP_ID_REQUIRED_GET_FABRIC_BY_ID
      );
    }

    logger.debug("getFabricById called", { groupId });

    try {
      const all = await (this as unknown as ESPRMNeoUser).getGroups();
      const found = all.find((g) => g.groupId === groupId);
      if (found) {
        if (found instanceof ESPRMNeoFabric) {
          logger.debug("getFabricById completed", "from cache");
          return found;
        }
        logger.debug("getFabricById completed", "from group");
        return fabricFromGroup({
          groupId: found.groupId,
          groupName: found.groupName,
          nodeIds: (found as { nodeIds?: string[] }).nodeIds,
        });
      }
    } catch (e) {
      logger.warn(
        "getFabricById: getGroups failed, returning lightweight fabric",
        e instanceof Error ? e.message : String(e)
      );
    }

    logger.debug("getFabricById completed", "lightweight fabric");
    return createLightweightFabric(groupId);
  };
