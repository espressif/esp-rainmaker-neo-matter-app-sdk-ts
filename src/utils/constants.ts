/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { APIPathV1 } from "@espressif/rmng-base-sdk";

/**
 * Matter-specific API paths built on {@link APIPathV1.group}.
 * Node-association verify/confirm paths use `APIPathV1` directly in helpers.
 */
export const MatterAPIPath = {
  groupMatterNoc: (groupId: string) => `${APIPathV1.group(groupId)}/matter-nocs`,
  groupCapabilities: (groupId: string) =>
    `${APIPathV1.group(groupId)}/capabilities`,
} as const;

/** Matter validation error codes. */
export const MatterValidationErrorCodes = {
  MISSING_MATTER_VENDOR_ID: "MISSING_MATTER_VENDOR_ID",
  MISSING_MATTER_COMMISSIONING_ADAPTOR: "MISSING_MATTER_COMMISSIONING_ADAPTOR",
  MISSING_REQUEST_ID: "MISSING_REQUEST_ID",
  MISSING_GROUP_ID: "MISSING_GROUP_ID",
  MISSING_CHALLENGE_RESPONSE: "MISSING_CHALLENGE_RESPONSE",
  MISSING_RAINMAKER_NODE_ID: "MISSING_RAINMAKER_NODE_ID",
  MISSING_MATTER_NODE_ID: "MISSING_MATTER_NODE_ID",
  MISSING_CSR: "MISSING_CSR",
  MISSING_QR_DATA: "MISSING_QR_DATA",
  INVALID_STATUS: "INVALID_STATUS",
  UNSUPPORTED_NODE_TYPE: "UNSUPPORTED_NODE_TYPE",
  UNSUPPORTED_EVENT_TYPE: "UNSUPPORTED_EVENT_TYPE",
} as const;

/** Status values for Matter commissioning operations. */
export const MatterStatusTypes = {
  SUCCESS: "success",
  FAILED: "failed",
  PENDING: "pending",
} as const;

/** Commissioning error codes. */
export const MatterCommissioningErrorCodes = {
  COMMISSIONING_REQUEST_FAILED: "COMMISSIONING_REQUEST_FAILED",
  INVALID_COMMISSIONING_STATE: "INVALID_COMMISSIONING_STATE",
  FABRIC_PREPARATION_FAILED: "FABRIC_PREPARATION_FAILED",
} as const;

/** Fabric management error codes. */
export const MatterFabricErrorCodes = {
  FABRIC_NOT_FOUND: "FABRIC_NOT_FOUND",
  FABRIC_CONVERSION_FAILED: "FABRIC_CONVERSION_FAILED",
  INVALID_FABRIC_CONFIG: "INVALID_FABRIC_CONFIG",
} as const;

/** Custom Matter error class labels. */
export const MatterErrorLabels = {
  ESPRMNGMatterValidationError: "ESPRMNGMatterValidationError",
  ESPRMNGMatterCommissioningError: "ESPRMNGMatterCommissioningError",
  ESPRMNGMatterFabricError: "ESPRMNGMatterFabricError",
  ESPRMNGMatterTransformError: "ESPRMNGMatterTransformError",
} as const;

/**
 * Message types for postMessage communication with the native platform.
 */
export const MatterPostMessageTypes = {
  COMMISSIONING_CONFIRMATION_REQUEST: "COMMISSIONING_CONFIRMATION_REQUEST",
  COMMISSIONING_CONFIRMATION_RESPONSE: "COMMISSIONING_CONFIRMATION_RESPONSE",
  ISSUE_NODE_NOC_RESPONSE: "ISSUE_NODE_NOC_RESPONSE",
  NODE_NOC_REQUEST: "NODE_NOC_REQUEST",
  COMMISSIONING_COMPLETE: "COMMISSIONING_COMPLETE",
  RMNG_ATTESTATION_CHALLENGE: "RMNG_ATTESTATION_CHALLENGE",
  RMNG_MATTER_ATTESTATION_DATA: "RMNG_MATTER_ATTESTATION_DATA",
} as const;

/** Progress descriptions emitted during `fabric.startCommissioning()`. */
export const ESPCommissioningProgressMessages = {
  STARTING_COMMISSIONING: "Starting commissioning",
  INITIATING_ASSOCIATION: "Initiating node association",
  REQUESTING_NOC: "Requesting NOC from backend",
  CONFIRMING_NODE: "Confirming node with backend",
  NODE_CONFIRMED: "Node confirmed successfully",
  COMMISSIONING_IN_PROGRESS: "Matter node commissioning in progress",
  NOC_REQUEST_FAILED: "NOC request failed.",
  NODE_CONFIRMATION_FAILED: "Matter node confirmation failed.",
} as const;

/** Internal identifier used when the SDK builds CDF payloads without an app adaptor id. */
export const RMNG_MATTER_SDK_NODE_IDENTIFIER = "esprmng-matter-sdk";

/** Error messages when Matter adapter is not configured. */
export const MatterAdapterError = {
  NOT_CONFIGURED:
    "Matter commissioning adaptor is not configured. Configure it via ESPRMNGMatterBase.configure() or setMatterCommissioningAdaptor() before commissioning.",
  CONTROL_NOT_CONFIGURED:
    "Matter control adapter is not configured. Configure it via ESPRMNGMatterBase.configure() for local Matter control.",
} as const;

/** Subscription channel ID for Matter local attribute subscriptions. */
export const MatterSubscriptionChannelIds = {
  MATTER: "matter",
} as const;

/** Global channel order for subscription manager (Matter before MQTT). */
export const GLOBAL_CHANNEL_ORDER = ["matter", "mqtt"] as const;

/** Defaults used by Matter local discovery subscriptions. */
export const MatterDiscoveryDefaults = {
  SERVICE_TYPE: "_matter._tcp.",
  DOMAIN: "local.",
} as const;

/** Error messages for ESPRMNGMatterBase operations. */
export const MatterBaseErrorMessages = {
  USER_NOT_LOGGED_IN: "User not logged in",
  /** @param nodeId - Node ID that was not found. */
  NODE_NOT_FOUND_IN_FABRIC: (nodeId: string) =>
    `Node ${nodeId} not found in any Matter fabric`,
} as const;

/** Default device name for Matter params (single-endpoint devices). */
export const MATTER_SUBSCRIPTION_DEFAULT_DEVICE_NAME = "Light";

/** Event type for RMNG node params changed (Matter attribute updates). */
export const MATTER_SUBSCRIPTION_NODE_PARAMS_CHANGED_EVENT =
  "rmaker.event.node_params_changed";

/** Error messages for Matter subscription channel. */
export const MatterSubscriptionErrorMessages = {
  FABRIC_ID_RESOLVE_FAILED: "Could not resolve fabric ID for node",
} as const;

/**
 * Matter node classification.
 *
 * - `pureMatter`: local Matter mesh only
 * - `rmngMatter`: RMNG cloud node with Matter support
 */
export enum ESPRMNGMatterNodeType {
  pureMatter = "pure_matter",
  rmngMatter = "rmng_matter",
}

/** Node types that support Matter subscriptions. */
export const MatterNodeTypes = {
  PURE_MATTER: ESPRMNGMatterNodeType.pureMatter,
  RMNG_MATTER: ESPRMNGMatterNodeType.rmngMatter,
  RAINMAKER_MATTER: "rainmaker_matter",
} as const;

/** Standard Matter cluster IDs for attribute mapping. */
export const MatterClusterId = {
  ON_OFF: 6,
  LEVEL_CONTROL: 8,
  COLOR_CONTROL: 768,
  TEMPERATURE_MEASUREMENT: 1026,
} as const;

/** Standard Matter attribute IDs within their clusters. */
export const MatterAttributeId = {
  ON_OFF: 0,
  CURRENT_LEVEL: 0,
  CURRENT_HUE: 0,
  CURRENT_SATURATION: 1,
  COLOR_TEMPERATURE_MIREDS: 7,
  MEASURED_VALUE: 0,
} as const;

/** RMNG param names for Matter-to-RMNG attribute mapping (single-endpoint devices). */
export const RMNG_PARAMS = {
  POWER: "Power",
  BRIGHTNESS: "Brightness",
  HUE: "Hue",
  SATURATION: "Saturation",
  CCT: "CCT",
  TEMPERATURE: "Temperature",
} as const;

/** Error messages for ESPRNMGFabric method validation. */
export const FabricValidationErrorMessages = {
  GROUP_ID_REQUIRED_ADD_NODE:
    "groupId is required on ESPRMNGFabric to add node to fabric",
  GROUP_ID_REQUIRED_CONFIRM_MAPPING:
    "groupId is required on ESPRMNGFabric to confirm user-node mapping",
  GROUP_ID_REQUIRED_GET_CSR_NONCE:
    "groupId is required on ESPRMNGFabric to get CSR nonce",
  REQUEST_ID_NOCSR_ATTESTATION_REQUIRED:
    "requestId, nocsrElements, attestationChallenge and attestationSignature are required",
  REQUEST_ID_CHALLENGE_NODE_ID_REQUIRED:
    "requestId, challengeResponse and nodeId are required for verifyNodeAssociation",
  REQUEST_ID_REQUIRED: "requestId is required for confirmUserNodeMapping",
  CSR_REQUIRED: "csr is required for issueUserNoC",
  GROUP_ID_REQUIRED_GET_FABRIC_DETAILS:
    "groupId is required on ESPRMNGFabric to get fabric details",
  FABRIC_DETAILS_NOT_FOUND:
    "Matter fabric details not found for this group",
  GROUP_ID_REQUIRED_CONVERT_TO_FABRIC:
    "groupId is required to convert group to Matter fabric",
  FABRIC_ALREADY_MATTER_ENABLED:
    "Group is already a Matter fabric",
} as const;

/**
 * Default capability sent when confirming user-node mapping.
 * "matter" = node is on the group's Matter fabric (RMNG API schema NodeCapabilityInfo:
 * rmng|matter). The matter capability is the correct default for the Matter assoc flow for 
 * pure-Matter node.
 */
export const DEFAULT_CONFIRM_CAPABILITY = "matter";

/** Request body keys for addNodeToMatterFabric (API snake_case). */
export const AddNodeToMatterFabricBodyKeys = {
  NOCSR_ELEMENTS: "nocsr_elements",
  ATTESTATION_CHALLENGE: "attestation_challenge",
  ATTESTATION_SIGNATURE: "attestation_signature",
  NODE_ID: "node_id",
} as const;

/** Request body keys for verifyNodeAssociation (challenge_response flow). */
export const VerifyNodeAssociationBodyKeys = {
  CHALLENGE_RESPONSE: "challenge_response",
  NODE_ID: "node_id",
} as const;

/** Cluster type for Matter endpoint cluster lookups (server vs client). */
export const MatterClusterType = {
  SERVER: "server",
  CLIENT: "client",
} as const;

/** Keys used in RMNG node config for Matter endpoint structure. */
export const NodeConfigKeys = {
  CONFIG: "config",
  ENDPOINTS: "endpoints",
  CLUSTERS: "clusters",
  SERVERS: "servers",
  CLIENTS: "clients",
  NODE_ID: "node_id",
  CONFIG_VERSION: "config_version",
} as const;

/** Swagger-compressed Matter endpoint keys (`config.config.endpoints`). */
export const MatterEndpointKeys = {
  CLUSTERS: "c",
  SERVERS: "s",
  /** Client cluster map under `c` (same letter as clusters at parent level). */
  CLIENTS: "c",
  DEVICE_TYPE: "dt",
} as const;

/** Radix for parsing endpoint/cluster IDs (hex vs decimal). */
export const PARSE_RADIX = {
  HEX: 16,
  DECIMAL: 10,
} as const;

/** Prefix for hex string IDs in config (e.g. "0x0001"). */
export const HEX_PREFIX = "0x";

/** Default endpoint ID when metadata endpoint has no endpointId. */
export const DEFAULT_ENDPOINT_ID = 0;

/** Error messages for ESPRMNGUser method validation. */
export const UserValidationErrorMessages = {
  GROUP_ID_REQUIRED_GET_FABRIC_BY_ID: "groupId is required for getFabricById",
  NAME_REQUIRED_GET_FABRIC_BY_NAME: "name is required for getFabricByName",
  GROUP_ID_REQUIRED_PREPARE_FABRIC:
    "groupId is required for prepareFabricForMatterCommissioning",
  NODE_ID_REQUIRED_GET_NODE_DETAILS:
    "nodeId is required for getNodeDetails",
} as const;

/** Storage key prefix for fabric Matter details (ESPRMNGStorage). */
export const FABRIC_DETAILS_STORAGE_KEY_PREFIX = "fabricDetails_";

/** Request body keys for createNewFabric (API snake_case). */
export const CreateNewFabricBodyKeys = {
  GROUP_NAME: "group_name",
  CAPABILITIES: "capabilities",
} as const;

/** Capability value for creating a Matter-enabled fabric. */
export const CREATE_FABRIC_CAPABILITY_MATTER = "matter";

/** Matter LevelControl attribute range (0–254). */
export const MATTER_LEVEL_MAX = 254;

/** MQTT transport key for cloud connectivity. */
export const MQTT_TRANSPORT_KEY = "mqtt";

/** Local Matter control transport key. Local always takes priority over MQTT for control. */
export const MATTER_LOCAL_TRANSPORT_KEY = "matter_local";

/** Default device name for Matter nodes when no name is provided. */
export const DEFAULT_MATTER_DEVICE_NAME = "Matter Device";

/** Matter device type IDs (Matter spec) mapped to CDF type for UI. */
export const MATTER_DEVICE_TYPE_TO_RAINMAKER: Record<number, string> = {
  256: "esp.device.lightbulb",
  257: "esp.device.lightbulb",
  269: "esp.device.lightbulb",
  268: "esp.device.lightbulb",
  259: "esp.device.switch",
  266: "esp.device.outlet",
  267: "esp.device.outlet",
  21: "esp.device.sensor",
  262: "esp.device.sensor",
  263: "esp.device.sensor",
  770: "esp.device.temperature-sensor",
  775: "esp.device.sensor",
  10: "esp.device.lock",
  514: "esp.device.blinds-internal",
  769: "esp.device.thermostat",
  43: "esp.device.fan",
  45: "esp.device.air-purifier",
};

/** Matter device types that support level control (brightness). */
export const MATTER_DEVICE_TYPES_WITH_LEVEL = [257, 267, 268, 269] as const;

/** Matter device types that support color control (hue/saturation). */
export const MATTER_DEVICE_TYPES_WITH_COLOR = [268] as const;

/** CDFdevice types for endpoint-based device building. */
export const CDFDeviceType = {
  LIGHTBULB: "esp.device.lightbulb",
  SWITCH: "esp.device.switch",
} as const;

/** CDFparam types for Matter attribute mapping. */
export const CDFParamType = {
  POWER: "esp.param.power",
  BRIGHTNESS: "esp.param.brightness",
  HUE: "esp.param.hue",
  SATURATION: "esp.param.saturation",
} as const;

/** CDFdata types for param descriptors. */
export const CDFDataType = {
  BOOL: "bool",
  INT: "int",
} as const;

/** CDFUI types for param display. */
export const CDFUiType = {
  TOGGLE: "esp.ui.toggle",
  SLIDER: "esp.ui.slider",
} as const;

/** CDFparam properties (read/write). */
export const CDFParamProperties = ["read", "write"] as const;

/** Bounds for level/hue/saturation params (0–MATTER_LEVEL_MAX). */
export const CDFLevelBounds = { min: 0, max: MATTER_LEVEL_MAX } as const;

/** Node type values in buildESPRMNGMatterNode payload. */
export const BuildMatterNodePayloadType = {
  PURE_MATTER: "pure_matter",
  RMNG_MATTER_NODE: "rmng matter node",
} as const;

/** Default config values for pure-Matter fallback nodes (no cloud config). */
export const PureMatterFallbackConfig = {
  CONFIG_VERSION: "0",
  TYPE: "pure_matter",
  MODEL: "Matter",
  FIRMWARE_VERSION: "unknown",
} as const;

/** Metadata keys used in buildESPRMNGMatterNode payload. */
export const BuildMatterNodeMetadataKeys = {
  MATTER: "Matter",
  GROUP_ID: "groupId",
  MATTER_NODE_ID: "matter_node_id",
} as const;

/** RMNG param `dataType` values for Matter cluster params. */
export const MatterParamDataType = {
  JSON: "json",
  OBJECT: "object",
  STRING: "string",
} as const;

/** RMNG param `properties` values for Matter cluster params. */
export const MatterParamProperty = {
  READ: "read",
  WRITE: "write",
} as const;

/** Matter cluster side labels used in param `type` (e.g. `"server:0x6"`). */
export const MatterClusterSide = {
  SERVER: "server",
  CLIENT: "client",
} as const;

export type MatterClusterSide =
  (typeof MatterClusterSide)[keyof typeof MatterClusterSide];

/** Error codes for non-fatal Matter node-config transform failures. */
export const MatterTransformErrorCodes = {
  SERVICE_PARAM_TRANSFORM_FAILURE: "SERVICE_PARAM_TRANSFORM_FAILURE",
  DEVICE_PARAM_TRANSFORM_FAILURE: "DEVICE_PARAM_TRANSFORM_FAILURE",
  DEVICE_TRANSFORM_FAILURE: "DEVICE_TRANSFORM_FAILURE",
  DEVICE_INSTANTIATION_FAILURE: "DEVICE_INSTANTIATION_FAILURE",
  SERVICE_TRANSFORM_FAILURE: "SERVICE_TRANSFORM_FAILURE",
  NODE_CONFIG_DEVICES_TRANSFORM_FAILURE: "NODE_CONFIG_DEVICES_TRANSFORM_FAILURE",
  NODE_CONFIG_SERVICES_TRANSFORM_FAILURE: "NODE_CONFIG_SERVICES_TRANSFORM_FAILURE",
  ATTRIBUTE_READ_FAILURE: "ATTRIBUTE_READ_FAILURE",
  NODE_MAPPING_PARTIAL_FAILURE: "NODE_MAPPING_PARTIAL_FAILURE",
  UNSUPPORTED_MATTER_NODE_DATA: "UNSUPPORTED_MATTER_NODE_DATA",
} as const;

/** Service type for root endpoint metadata clusters. */
export const MatterMetadataServiceName = "Matter Metadata";

/** Service type for root endpoint metadata clusters. */
export const MatterMetadataServiceType = "matter.metadata";

