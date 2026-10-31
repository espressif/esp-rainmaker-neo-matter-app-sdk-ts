/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { ESPSigV4APIManager, Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import type { ESPRMNeoIssueUserNoCResponse } from "../../types/io/output";
import type { ESPRMNeoIssueUserNoCRequest } from "../../types/io/input";
import { ESPRMNeoMatterValidationError } from "../../utils/error/ESPRMNeoMatterValidationError";
import {
  MatterAPIPath,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  extractCsrFromResult,
  resolveFabricIdFromDetails,
} from "../../utils/helpers/commissioning";

const logger = new Logger("IssueUserNoC");

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Issues a Node Operational Certificate (NOC) for the current user in this fabric.
     * Generates CSR via the commissioning adaptor when not supplied.
     *
     * Works for any fabric member: the cloud embeds the admin CAT for primary
     * users and the operate CAT for shared (secondary) users, so this is also
     * the join path for a fabric shared by another user.
     *
     * @param request - Optional CSR string or request object with csr.
     * @returns Promise resolving to ESPRMNeoIssueUserNoCResponse (noc plus the
     * controller node id, mirrored on both `matter_node_id` and `matter_user_id`).
     */
    issueUserNoC(
      request?: ESPRMNeoIssueUserNoCRequest | string
    ): Promise<ESPRMNeoIssueUserNoCResponse>;
  }
}

ESPRMNeoFabric.prototype.issueUserNoC = async function (
  request?: ESPRMNeoIssueUserNoCRequest | string
): Promise<ESPRMNeoIssueUserNoCResponse> {
  let csr = typeof request === "string" ? request : request?.csr;

  if (!csr) {
    const adapter = ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor;
    if (!adapter) {
      throw new ESPRMNeoMatterValidationError(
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
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_CSR
    );
  }

  const groupId = this.groupId;
  if (!groupId) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_GROUP_ID
    );
  }

  const path = MatterAPIPath.groupMatterNoc(groupId);
  logger.debug("issueUserNoC called", { path });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNeoIssueUserNoCResponse>(
    "POST",
    path,
    {
      csr,
    }
  );
  logger.debug("issueUserNoC completed");
  // The cloud returns the controller node id as `matter_node_id`; older API
  // docs call the same value `matter_user_id`. Mirror it onto both fields so
  // consumers can read either name.
  const controllerNodeId = response.matter_node_id ?? response.matter_user_id;
  return {
    ...response,
    matter_node_id: controllerNodeId,
    matter_user_id: controllerNodeId,
  };
};
