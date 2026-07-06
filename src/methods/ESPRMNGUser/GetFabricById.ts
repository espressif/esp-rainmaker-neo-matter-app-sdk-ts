/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser, Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { UserValidationErrorMessages } from "../../utils/constants";
import {
  fabricFromGroup,
  createLightweightFabric,
} from "../../utils/helpers/fabric";
import { registerMatterNodes } from "../../services/ESPRMNGMatterHelpers/MatterNodeRegistry";
import { buildMatterStubsFromNodeDetails } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";

const logger = new Logger("GetFabricById");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Returns an ESPRMNGFabric for the given groupId.
     * Tries cached groups first via getGroups(); if not found or getGroups fails,
     * returns a lightweight fabric with the given groupId (no network call).
     *
     * @param groupId - The group/fabric ID to look up.
     * @returns Promise resolving to ESPRMNGFabric.
     */
    getFabricById(groupId: string): Promise<ESPRMNGFabric>;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).getFabricById = async function (
  groupId: string
): Promise<ESPRMNGFabric> {
  if (!groupId) {
    throw new Error(UserValidationErrorMessages.GROUP_ID_REQUIRED_GET_FABRIC_BY_ID);
  }

  logger.debug("getFabricById called", { groupId });

  try {
    const all = await (this as unknown as ESPRMNGUser).getGroups();
    const found = all.find((g) => g.groupId === groupId);
    if (found) {
      if (found instanceof ESPRMNGFabric) {
        registerMatterNodes(buildMatterStubsFromNodeDetails(found));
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
