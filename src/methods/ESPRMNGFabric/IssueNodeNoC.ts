/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPRMNGMatterBase } from "../../ESPRMNGMatterBase";
import { ESPRMNGMatterCommissioningRequest } from "../../ESPRMNGMatterCommissioningRequest";
import type { ESPRMNGIssueNodeNoCRequest } from "../../types/io/input";
import type { ESPRMNGFabricDetails } from "../../types/fabric";
import type { VerifyMatterResponse } from "../../types/io/output";
import {
  MatterPostMessageTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import { ESPRMNGMatterCommissioningError } from "../../utils/error/ESPRMNGMatterCommissioningError";
import { ESPRMNGMatterValidationError } from "../../utils/error/ESPRMNGMatterValidationError";

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Entry point for device NOC issuance.
     * On RMNG this delegates to {@link ESPRMNGFabric.addNodeToMatterFabric}
     * (attestation verify).
     */
    issueNodeNoC(
      request: ESPRMNGIssueNodeNoCRequest
    ): Promise<ESPRMNGMatterCommissioningRequest>;
  }
}

function hasAttestationFields(
  request: ESPRMNGIssueNodeNoCRequest
): boolean {
  return Boolean(
    request.requestId &&
      request.nocsrElements &&
      request.attestationChallenge &&
      request.attestationSignature
  );
}

function mapFabricDetails(
  matterRaw: Record<string, unknown>
): ESPRMNGFabricDetails {
  return {
    rootCa: String(matterRaw.root_ca ?? ""),
    groupCatIdAdmin: String(matterRaw.group_cat_id_admin ?? ""),
    groupCatIdOperate: String(matterRaw.group_cat_id_operate ?? ""),
    ipk: String(matterRaw.ipk ?? ""),
    fabricId: matterRaw.fabric_id ? String(matterRaw.fabric_id) : undefined,
  };
}

function createNodeNoCResponse(
  verifyResponse: VerifyMatterResponse,
  request: ESPRMNGIssueNodeNoCRequest,
  fabricDetails: ESPRMNGFabricDetails
): Record<string, unknown> {
  return {
    status: MatterStatusTypes.SUCCESS,
    requestId: request.requestId,
    deviceId: request.deviceId ?? verifyResponse.node_id,
    rootCert: fabricDetails.rootCa,
    operationalCert: verifyResponse.noc,
    ipk: fabricDetails.ipk,
    vendorId: ESPRMNGMatterBase.matterVendorId,
    matterNodeId: verifyResponse.matter_node_id,
  };
}

ESPRMNGFabric.prototype.issueNodeNoC = async function (
  request: ESPRMNGIssueNodeNoCRequest
): Promise<ESPRMNGMatterCommissioningRequest> {
  if (!hasAttestationFields(request)) {
    if (request.csr?.trim()) {
      throw new ESPRMNGMatterCommissioningError("INVALID_COMMISSIONING_STATE");
    }
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_CSR
    );
  }

  const adapter = ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor;
  if (!adapter) {
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_MATTER_COMMISSIONING_ADAPTOR
    );
  }

  let fabricDetails = this.fabricDetails
    ? mapFabricDetails(this.fabricDetails as unknown as Record<string, unknown>)
    : undefined;
  if (!fabricDetails?.rootCa) {
    const matterRaw = await this.getFabricDetails();
    fabricDetails = mapFabricDetails(matterRaw as unknown as Record<string, unknown>);
  }

  const verifyResponse = await this.addNodeToMatterFabric({
    requestId: request.requestId,
    nocsrElements: request.nocsrElements,
    attestationChallenge: request.attestationChallenge,
    attestationSignature: request.attestationSignature,
    nodeId: request.nodeId,
  });

  const nodeNoCResponse = createNodeNoCResponse(
    verifyResponse,
    request,
    fabricDetails
  );

  await adapter.postMessage({
    type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
    data: nodeNoCResponse,
  });

  return new ESPRMNGMatterCommissioningRequest({
    requestId: request.requestId,
    groupId: this.groupId,
    status: MatterStatusTypes.SUCCESS,
    description: verifyResponse.message ?? "",
    certificates: [{ node_noc: verifyResponse.noc }],
  });
};
