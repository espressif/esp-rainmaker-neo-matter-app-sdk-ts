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
    "ESPRMNGMatterValidationError: Matter Vendor ID is required and cannot be empty. Provide matterVendorId in ESPRMNGMatterBase.configure() (e.g. '0x131B').",
  MISSING_MATTER_COMMISSIONING_ADAPTOR:
    "ESPRMNGMatterValidationError: Matter commissioning adaptor is not configured. Configure it using ESPRMNGMatterBase.configure() or setMatterCommissioningAdaptor() before starting commissioning.",
  MISSING_CSR:
    "ESPRMNGMatterValidationError: CSR is required for this Matter operation.",
  MISSING_QR_DATA:
    "ESPRMNGMatterValidationError: QR code or onboarding payload is required for commissioning.",
  INVALID_STATUS:
    "ESPRMNGMatterValidationError: Invalid commissioning status.",
  UNSUPPORTED_NODE_TYPE:
    "ESPRMNGMatterValidationError: Unsupported Matter node type.",
  UNSUPPORTED_EVENT_TYPE:
    "ESPRMNGMatterValidationError: Unsupported Matter commissioning event type.",
  MISSING_REQUEST_ID:
    "ESPRMNGMatterValidationError: requestId is required for this Matter operation.",
  MISSING_GROUP_ID:
    "ESPRMNGMatterValidationError: groupId is required for this Matter operation.",
  MISSING_CHALLENGE_RESPONSE:
    "ESPRMNGMatterValidationError: challengeResponse is required for this Matter operation.",
  MISSING_RAINMAKER_NODE_ID:
    "ESPRMNGMatterValidationError: nodeId is required for this Matter operation.",
  MISSING_MATTER_NODE_ID:
    "ESPRMNGMatterValidationError: matterNodeId is required for this Matter operation.",
};

const matterCommissioningErrorMessages: Record<
  keyof typeof MatterCommissioningErrorCodes,
  string
> = {
  COMMISSIONING_REQUEST_FAILED:
    "ESPRMNGMatterCommissioningError: Matter node commissioning request failed. Please check device connectivity and try again.",
  INVALID_COMMISSIONING_STATE:
    "ESPRMNGMatterCommissioningError: Invalid commissioning state. RMNG uses attestation verify (addNodeToMatterFabric) rather than RainMaker CSR-only issueNodeNoC.",
  FABRIC_PREPARATION_FAILED:
    "ESPRMNGMatterCommissioningError: Failed to prepare fabric for Matter commissioning. Please ensure the fabric is valid and try again.",
};

const matterFabricErrorMessages: Record<
  keyof typeof MatterFabricErrorCodes,
  string
> = {
  FABRIC_NOT_FOUND:
    "ESPRMNGMatterFabricError: Matter fabric not found. The specified fabric ID may be invalid or the fabric may have been deleted.",
  FABRIC_CONVERSION_FAILED:
    "ESPRMNGMatterFabricError: Failed to convert group to Matter fabric. Group may not be eligible for conversion.",
  INVALID_FABRIC_CONFIG:
    "ESPRMNGMatterFabricError: Invalid fabric configuration. Please check fabric parameters and security settings.",
};

const matterTransformErrorMessages: Record<
  keyof typeof MatterTransformErrorCodes,
  string
> = {
  SERVICE_PARAM_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform a Matter service cluster param.",
  DEVICE_PARAM_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform a Matter device cluster param.",
  DEVICE_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform a Matter endpoint device.",
  DEVICE_INSTANTIATION_FAILURE:
    "ESPRMNGMatterTransformError: Failed to instantiate a Matter device on the node.",
  SERVICE_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform Matter root-endpoint services.",
  NODE_CONFIG_DEVICES_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform Matter nodeConfig devices.",
  NODE_CONFIG_SERVICES_TRANSFORM_FAILURE:
    "ESPRMNGMatterTransformError: Failed to transform Matter nodeConfig services.",
  ATTRIBUTE_READ_FAILURE:
    "ESPRMNGMatterTransformError: Failed to read a Matter cluster attribute value.",
  NODE_MAPPING_PARTIAL_FAILURE:
    "ESPRMNGMatterTransformError: Failed to map one or more node details during transform.",
  UNSUPPORTED_MATTER_NODE_DATA:
    "ESPRMNGMatterTransformError: mapMatterNodeData only supports Matter nodes with metadata.Matter.",
};

export { matterTransformErrorMessages, matterCommissioningErrorMessages, matterFabricErrorMessages };
