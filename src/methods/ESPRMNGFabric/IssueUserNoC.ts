/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPSigV4APIManager, Logger } from "@espressif/rmng-base-sdk";
import type { ESPRMNGIssueUserNoCResponse } from "../../types/output";
import type { ESPRMNGIssueUserNoCRequest } from "../../types/input";
import {
  MatterAPIPath,
  FabricValidationErrorMessages,
} from "../../utils/constants";

const logger = new Logger("IssueUserNoC");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Generate a Matter Node Operational Certificate (NOC) for the current user
     * in this Matter-enabled fabric.
     * Calls POST /v1/groups/{groupId}/matter-noc with the provided CSR.
     *
     * @param request - CSR string or request object with csr (for future extensibility).
     * @returns Promise resolving to ESPRMNGIssueUserNoCResponse (noc, matter_user_id).
     */
    issueUserNoC(
      request: ESPRMNGIssueUserNoCRequest | string
    ): Promise<ESPRMNGIssueUserNoCResponse>;
  }
}

ESPRMNGFabric.prototype.issueUserNoC = async function (
  request: ESPRMNGIssueUserNoCRequest | string
): Promise<ESPRMNGIssueUserNoCResponse> {
  const csr = typeof request === "string" ? request : request.csr;
  if (!csr) {
    throw new Error(FabricValidationErrorMessages.CSR_REQUIRED);
  }

  const groupId = (this as unknown as { groupId?: string }).groupId ?? "";
  const path = MatterAPIPath.groupMatterNoc(groupId);
  logger.debug("issueUserNoC called", { path });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNGIssueUserNoCResponse>("POST", path, {
    csr,
  });
  logger.debug("issueUserNoC completed");
  return response;
};
