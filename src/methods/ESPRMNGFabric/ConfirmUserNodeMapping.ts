/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPSigV4APIManager, Logger } from "@espressif/rmng-base-sdk";
import type { SuccessResponse } from "@espressif/rmng-base-sdk";
import {
  MatterAPIPath,
  FabricValidationErrorMessages,
  DEFAULT_CONFIRM_CAPABILITY,
} from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";

const logger = new Logger("ConfirmUserNodeMapping");

export interface ConfirmUserNodeMappingRequest {
  requestId: string;
  capabilities?: string[];
}

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Confirms the user-node mapping for a node association request.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/confirm.
     *
     * @param params - Request with requestId and optional capabilities (defaults to ["acc"]).
     * @returns Promise resolving to SuccessResponse.
     */
    confirmUserNodeMapping(
      params: ConfirmUserNodeMappingRequest
    ): Promise<SuccessResponse>;
  }
}

ESPRMNGFabric.prototype.confirmUserNodeMapping = async function (
  params: ConfirmUserNodeMappingRequest
): Promise<SuccessResponse> {
  const groupId = getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONFIRM_MAPPING
  );

  if (!params.requestId) {
    throw new Error(FabricValidationErrorMessages.REQUEST_ID_REQUIRED);
  }

  const path = MatterAPIPath.groupNodeAssocConfirm(groupId, params.requestId);
  const body = {
    capabilities: params.capabilities ?? [DEFAULT_CONFIRM_CAPABILITY],
  };
  logger.debug("confirmUserNodeMapping called", { path });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<SuccessResponse>("POST", path, body);
  logger.debug("confirmUserNodeMapping completed");
  return response;
};
