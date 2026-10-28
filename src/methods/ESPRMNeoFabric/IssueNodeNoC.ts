/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import { ESPRMNeoMatterCommissioningRequest } from "../../ESPRMNeoMatterCommissioningRequest";
import type { ESPRMNeoIssueNodeNoCRequest } from "../../types/io/input";
import type { ESPRMNeoFabricDetails } from "../../types/fabric";
import type { VerifyMatterResponse } from "../../types/io/output";
import {
  MatterPostMessageTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import { ESPRMNeoMatterCommissioningError } from "../../utils/error/ESPRMNeoMatterCommissioningError";
import { ESPRMNeoMatterValidationError } from "../../utils/error/ESPRMNeoMatterValidationError";

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Entry point for device NOC issuance.
     * On RMNeo this delegates to {@link ESPRMNeoFabric.addNodeToMatterFabric}
     * (attestation verify).
     */
    issueNodeNoC(
      request: ESPRMNeoIssueNodeNoCRequest
    ): Promise<ESPRMNeoMatterCommissioningRequest>;
  }
}

function hasAttestationFields(request: ESPRMNeoIssueNodeNoCRequest): boolean {
  return Boolean(
    request.requestId &&
    request.nocsrElements &&
    request.attestationChallenge &&
    request.attestationSignature
  );
}

function mapFabricDetails(
  matterRaw: Record<string, unknown>
): ESPRMNeoFabricDetails {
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
  request: ESPRMNeoIssueNodeNoCRequest,
  fabricDetails: ESPRMNeoFabricDetails
): Record<string, unknown> {
  return {
    status: MatterStatusTypes.SUCCESS,
    requestId: request.requestId,
    deviceId: request.deviceId ?? verifyResponse.node_id,
    rootCert: fabricDetails.rootCa,
    operationalCert: verifyResponse.noc,
    ipk: fabricDetails.ipk,
    vendorId: ESPRMNeoMatterBase.matterVendorId,
    matterNodeId: verifyResponse.matter_node_id,
  };
}

ESPRMNeoFabric.prototype.issueNodeNoC = async function (
  request: ESPRMNeoIssueNodeNoCRequest
): Promise<ESPRMNeoMatterCommissioningRequest> {
  if (!hasAttestationFields(request)) {
    if (request.csr?.trim()) {
      throw new ESPRMNeoMatterCommissioningError("INVALID_COMMISSIONING_STATE");
    }
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_CSR
    );
  }

  const adapter = ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor;
  if (!adapter) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_MATTER_COMMISSIONING_ADAPTOR
    );
  }

  let fabricDetails = this.fabricDetails
    ? mapFabricDetails(this.fabricDetails as unknown as Record<string, unknown>)
    : undefined;
  if (!fabricDetails?.rootCa) {
    const matterRaw = await this.getFabricDetails();
    fabricDetails = mapFabricDetails(
      matterRaw as unknown as Record<string, unknown>
    );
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

  return new ESPRMNeoMatterCommissioningRequest({
    requestId: request.requestId,
    groupId: this.groupId,
    status: MatterStatusTypes.SUCCESS,
    description: verifyResponse.message ?? "",
    certificates: [{ node_noc: verifyResponse.noc }],
  });
};
