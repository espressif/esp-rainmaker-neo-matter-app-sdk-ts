/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import {
  Logger,
  type SuccessResponse,
} from "@espressif/rmng-base-sdk";
import type { ESPRMNGConfirmUserNodeMappingRequest } from "../../types/io/input";
import {
  FabricValidationErrorMessages,
} from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { postConfirmUserNodeMapping } from "../../services/ESPRMNGMatterHelpers/CommissioningRequestHelpers";

const logger = new Logger("ConfirmUserNodeMapping");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Confirms the user-node mapping for a node association request.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/confirm.
     *
     * @param params - Request with requestId and optional capabilities (empty body when omitted).
     * @returns Promise resolving to SuccessResponse.
     */
    confirmUserNodeMapping(
      params: ESPRMNGConfirmUserNodeMappingRequest
    ): Promise<SuccessResponse>;
  }
}

ESPRMNGFabric.prototype.confirmUserNodeMapping = async function (
  params: ESPRMNGConfirmUserNodeMappingRequest
): Promise<SuccessResponse> {
  getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONFIRM_MAPPING
  );

  logger.debug("confirmUserNodeMapping called", { requestId: params.requestId });
  const response = await postConfirmUserNodeMapping(this, params);
  logger.debug("confirmUserNodeMapping completed");
  return response;
};
