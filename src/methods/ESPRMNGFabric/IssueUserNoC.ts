/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPSigV4APIManager, Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterBase } from "../../ESPRMNGMatterBase";
import type { ESPRMNGIssueUserNoCResponse } from "../../types/io/output";
import type { ESPRMNGIssueUserNoCRequest } from "../../types/io/input";
import { ESPRMNGMatterValidationError } from "../../utils/error/ESPRMNGMatterValidationError";
import {
  MatterAPIPath,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  extractCsrFromResult,
  resolveFabricIdFromDetails,
} from "../../utils/helpers/commissioning";

const logger = new Logger("IssueUserNoC");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Issues a Node Operational Certificate (NOC) for the current user in this fabric.
     * Generates CSR via the commissioning adaptor when not supplied.
     *
     * @param request - Optional CSR string or request object with csr.
     * @returns Promise resolving to ESPRMNGIssueUserNoCResponse (noc, matter_user_id).
     */
    issueUserNoC(
      request?: ESPRMNGIssueUserNoCRequest | string
    ): Promise<ESPRMNGIssueUserNoCResponse>;
  }
}

ESPRMNGFabric.prototype.issueUserNoC = async function (
  request?: ESPRMNGIssueUserNoCRequest | string
): Promise<ESPRMNGIssueUserNoCResponse> {
  let csr = typeof request === "string" ? request : request?.csr;

  if (!csr) {
    const adapter = ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor;
    if (!adapter) {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.MISSING_MATTER_COMMISSIONING_ADAPTOR
      );
    }

    const matterDetails = this.fabricDetails ?? (await this.getFabricDetails());
    const csrResult = await adapter.generateCSR({
      groupId: this.groupId,
      fabricId: resolveFabricIdFromDetails(this, matterDetails),
      name: this.groupName,
    });
    csr = extractCsrFromResult(csrResult);
  }

  if (!csr) {
    throw new ESPRMNGMatterValidationError(MatterValidationErrorCodes.MISSING_CSR);
  }

  const groupId = this.groupId;
  if (!groupId) {
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_GROUP_ID
    );
  }

  const path = MatterAPIPath.groupMatterNoc(groupId);
  logger.debug("issueUserNoC called", { path });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNGIssueUserNoCResponse>("POST", path, {
    csr,
  });
  logger.debug("issueUserNoC completed");
  return response;
};
