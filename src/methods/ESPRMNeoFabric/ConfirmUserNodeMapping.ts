/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import {
  Logger,
  type SuccessResponse,
} from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoConfirmUserNodeMappingRequest } from "../../types/io/input";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { postConfirmUserNodeMapping } from "../../services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers";

const logger = new Logger("ConfirmUserNodeMapping");

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Confirms the user-node mapping for a node association request.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/confirm.
     *
     * @param params - Request with requestId and optional capabilities (empty body when omitted).
     * @returns Promise resolving to SuccessResponse.
     */
    confirmUserNodeMapping(
      params: ESPRMNeoConfirmUserNodeMappingRequest
    ): Promise<SuccessResponse>;
  }
}

ESPRMNeoFabric.prototype.confirmUserNodeMapping = async function (
  params: ESPRMNeoConfirmUserNodeMappingRequest
): Promise<SuccessResponse> {
  getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONFIRM_MAPPING
  );

  logger.debug("confirmUserNodeMapping called", {
    requestId: params.requestId,
  });

  // POST …/node-assoc-requests/{requestId}/confirm. Identity only, keyed by
  // requestId: no node config or endpoint metadata crosses on this stack.
  const response = await postConfirmUserNodeMapping(this, params);

  // SuccessResponse is `{ message?: string }` — this endpoint returns no node id.
  logger.debug("confirmUserNodeMapping completed");
  return response;
};
