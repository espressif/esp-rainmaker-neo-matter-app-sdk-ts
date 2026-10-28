/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MatterValidationErrorCodes,
  MatterCommissioningErrorCodes,
  MatterFabricErrorCodes,
  MatterTransformErrorCodes,
} from "../constants";

export const matterValidationErrorMessages: Record<
  keyof typeof MatterValidationErrorCodes,
  string
> = {
  MISSING_MATTER_VENDOR_ID:
    "ESPRMNeoMatterValidationError: Matter Vendor ID is required and cannot be empty. Provide matterVendorId in ESPRMNeoMatterBase.configure() (e.g. '0x131B').",
  MISSING_MATTER_COMMISSIONING_ADAPTOR:
    "ESPRMNeoMatterValidationError: Matter commissioning adaptor is not configured. Configure it using ESPRMNeoMatterBase.configure() or setMatterCommissioningAdaptor() before starting commissioning.",
  MISSING_CSR:
    "ESPRMNeoMatterValidationError: CSR is required for this Matter operation.",
  MISSING_QR_DATA:
    "ESPRMNeoMatterValidationError: QR code or onboarding payload is required for commissioning.",
  INVALID_STATUS:
    "ESPRMNeoMatterValidationError: Invalid commissioning status.",
  UNSUPPORTED_NODE_TYPE:
    "ESPRMNeoMatterValidationError: Unsupported Matter node type.",
  UNSUPPORTED_EVENT_TYPE:
    "ESPRMNeoMatterValidationError: Unsupported Matter commissioning event type.",
  MISSING_REQUEST_ID:
    "ESPRMNeoMatterValidationError: requestId is required for this Matter operation.",
  MISSING_GROUP_ID:
    "ESPRMNeoMatterValidationError: groupId is required for this Matter operation.",
  MISSING_CHALLENGE_RESPONSE:
    "ESPRMNeoMatterValidationError: challengeResponse is required for this Matter operation.",
  MISSING_RAINMAKER_NODE_ID:
    "ESPRMNeoMatterValidationError: nodeId is required for this Matter operation.",
  MISSING_MATTER_NODE_ID:
    "ESPRMNeoMatterValidationError: matterNodeId is required for this Matter operation.",
};

const matterCommissioningErrorMessages: Record<
  keyof typeof MatterCommissioningErrorCodes,
  string
> = {
  COMMISSIONING_REQUEST_FAILED:
    "ESPRMNeoMatterCommissioningError: Matter node commissioning request failed. Please check device connectivity and try again.",
  INVALID_COMMISSIONING_STATE:
    "ESPRMNeoMatterCommissioningError: Invalid commissioning state. RMNeo uses attestation verify (addNodeToMatterFabric) rather than RainMaker CSR-only issueNodeNoC.",
  MISSING_FABRIC_CREDENTIALS:
    "ESPRMNeoMatterCommissioningError: Missing required fabric details (rootCa/ipk) for commissioning.",
};

const matterFabricErrorMessages: Record<
  keyof typeof MatterFabricErrorCodes,
  string
> = {
  FABRIC_NOT_FOUND:
    "ESPRMNeoMatterFabricError: Matter fabric not found. The specified fabric ID may be invalid or the fabric may have been deleted.",
  FABRIC_CONVERSION_FAILED:
    "ESPRMNeoMatterFabricError: Failed to convert group to Matter fabric. Group may not be eligible for conversion.",
};

const matterTransformErrorMessages: Record<
  keyof typeof MatterTransformErrorCodes,
  string
> = {
  DEVICE_TRANSFORM_FAILURE:
    "ESPRMNeoMatterTransformError: Failed to transform a Matter endpoint device.",
};

export {
  matterTransformErrorMessages,
  matterCommissioningErrorMessages,
  matterFabricErrorMessages,
};
