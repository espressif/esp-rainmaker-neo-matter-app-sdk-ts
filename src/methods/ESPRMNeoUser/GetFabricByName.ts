/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoUser, Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { UserValidationErrorMessages } from "../../utils/constants";
import { fabricFromGroup } from "../../utils/helpers/fabric";

const logger = new Logger("GetFabricByName");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoUser {
    /**
     * Returns the first fabric (group) whose name matches the given name, or undefined.
     * Uses getGroups() and finds by groupName.
     *
     * @param name - The group/fabric name to look up.
     * @returns Promise resolving to ESPRMNeoFabric if found, undefined otherwise.
     */
    getFabricByName(name: string): Promise<ESPRMNeoFabric | undefined>;
  }
}

(ESPRMNeoUser.prototype as unknown as Record<string, unknown>).getFabricByName =
  async function (name: string): Promise<ESPRMNeoFabric | undefined> {
    if (!name) {
      throw new Error(
        UserValidationErrorMessages.NAME_REQUIRED_GET_FABRIC_BY_NAME
      );
    }

    logger.debug("getFabricByName called", { name });
    const groups = await (this as unknown as ESPRMNeoUser).getGroups();
    const found = groups.find((g) => g.groupName === name);
    if (!found) {
      logger.debug("getFabricByName completed", "not found");
      return undefined;
    }
    if (found instanceof ESPRMNeoFabric) {
      logger.debug("getFabricByName completed", "found");
      return found;
    }
    logger.debug("getFabricByName completed", "from group");
    return fabricFromGroup({
      groupId: found.groupId,
      groupName: found.groupName,
      nodeIds: (found as { nodeIds?: string[] }).nodeIds,
    });
  };
