/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNeoUser,
  ESPSigV4APIManager,
  APIPathV1,
  Logger,
} from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type { ESPRMNeoCreateFabricResponse } from "../../types/io/output";
import {
  CreateNewFabricBodyKeys,
  CREATE_FABRIC_CAPABILITY_MATTER,
} from "../../utils/constants";
import { buildFabricFromCreateResponse } from "../../utils/helpers/fabric";

const logger = new Logger("CreateNewFabric");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoUser {
    /**
     * Creates a new fabric (group) with Matter capability and returns an ESPRMNeoFabric.
     * Calls POST /v1/groups with group name and matter capability; persists Matter details to storage.
     *
     * @param groupName - Display name for the new fabric/group.
     * @returns Promise resolving to ESPRMNeoFabric for the new fabric.
     */
    createNewFabric(groupName: string): Promise<ESPRMNeoFabric>;
  }
}

(ESPRMNeoUser.prototype as unknown as Record<string, unknown>).createNewFabric =
  async function (groupName: string): Promise<ESPRMNeoFabric> {
    logger.debug("createNewFabric called", { groupName });
    const api = ESPSigV4APIManager.getInstance();
    const response = await api.request<ESPRMNeoCreateFabricResponse>(
      "POST",
      APIPathV1.GROUPS,
      {
        [CreateNewFabricBodyKeys.GROUP_NAME]: groupName,
        [CreateNewFabricBodyKeys.CAPABILITIES]: [
          CREATE_FABRIC_CAPABILITY_MATTER,
        ],
      }
    );

    const fabric = buildFabricFromCreateResponse(response, groupName);
    logger.debug("createNewFabric completed", { groupId: response.group_id });
    return fabric;
  };
