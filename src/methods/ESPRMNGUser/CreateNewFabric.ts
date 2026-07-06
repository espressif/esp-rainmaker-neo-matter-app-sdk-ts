/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGUser,
  ESPSigV4APIManager,
  APIPathV1,
  Logger,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type { ESPRMNGCreateFabricResponse } from "../../types/io/output";
import {
  CreateNewFabricBodyKeys,
  CREATE_FABRIC_CAPABILITY_MATTER,
} from "../../utils/constants";
import {
  persistFabricMatterDetails,
  buildFabricFromCreateResponse,
} from "../../utils/helpers/fabric";

const logger = new Logger("CreateNewFabric");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Creates a new fabric (group) with Matter capability and returns an ESPRMNGFabric.
     * Calls POST /v1/groups with group name and matter capability; persists Matter details to storage.
     *
     * @param groupName - Display name for the new fabric/group.
     * @returns Promise resolving to ESPRMNGFabric for the new fabric.
     */
    createNewFabric(groupName: string): Promise<ESPRMNGFabric>;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).createNewFabric = async function (
  groupName: string
): Promise<ESPRMNGFabric> {
  logger.debug("createNewFabric called", { groupName });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNGCreateFabricResponse>(
    "POST",
    APIPathV1.GROUPS,
    {
      [CreateNewFabricBodyKeys.GROUP_NAME]: groupName,
      [CreateNewFabricBodyKeys.CAPABILITIES]: [CREATE_FABRIC_CAPABILITY_MATTER],
    }
  );

  if (response.matter) {
    await persistFabricMatterDetails(response.group_id, response.matter);
  }

  const fabric = buildFabricFromCreateResponse(response, groupName);
  logger.debug("createNewFabric completed", { groupId: response.group_id });
  return fabric;
};
