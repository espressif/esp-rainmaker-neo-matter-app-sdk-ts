/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * API paths specific to Matter SDK operations.
 */
export const MatterAPIPath = {
  groupMatterNoc: (groupId: string) => `/v1/groups/${groupId}/matter-noc`,
  groupNodeAssocConfirm: (groupId: string, requestId: string) =>
    `/v1/groups/${groupId}/node-assoc-requests/${requestId}/confirm`,
} as const;

/** Matter validation error codes (same pattern as Rainmaker Matter SDK). */
export const MatterValidationErrorCodes = {
  MISSING_MATTER_VENDOR_ID: "MISSING_MATTER_VENDOR_ID",
  MISSING_MATTER_ADAPTER: "MISSING_MATTER_ADAPTER",
} as const;

/** Error messages when Matter adapter is not configured. */
export const MatterAdapterError = {
  NOT_CONFIGURED:
    "Matter adapter is not configured. Configure it via ESPRMNGMatterBase.configure() or setMatterAdapter() before commissioning.",
  CONTROL_NOT_CONFIGURED:
    "Matter control adapter is not configured. Configure it via ESPRMNGMatterBase.configure() for local Matter control.",
} as const;

/** Subscription channel ID for Matter local attribute subscriptions. */
export const MatterSubscriptionChannelIds = {
  MATTER: "matter",
} as const;

/** Global channel order for subscription manager (Matter before MQTT). */
export const GLOBAL_CHANNEL_ORDER = ["matter", "mqtt"] as const;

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

/** Node types that support Matter subscriptions. */
export const MatterNodeTypes = {
  PURE_MATTER: "pure_matter",
  RMNG_MATTER: "rmng_matter",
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
  REQUEST_ID_REQUIRED: "requestId is required for confirmUserNodeMapping",
  CSR_REQUIRED: "csr is required for issueUserNoC",
} as const;

/** Default capability sent when confirming user-node mapping. */
export const DEFAULT_CONFIRM_CAPABILITY = "acc";

/** Request body keys for addNodeToMatterFabric (API snake_case). */
export const AddNodeToMatterFabricBodyKeys = {
  NOCSR_ELEMENTS: "nocsr_elements",
  ATTESTATION_CHALLENGE: "attestation_challenge",
  ATTESTATION_SIGNATURE: "attestation_signature",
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

/** API response status values for Matter local transport. */
export const MatterLocalTransportStatus = {
  SUCCESS: "success",
  FAILURE: "failure",
} as const;

/** Messages for Matter local transport API responses and errors. */
export const MatterLocalTransportMessages = {
  ADAPTER_NOT_CONFIGURED: "Matter control adapter not configured",
  PARAMS_SET_SUCCESS: "Parameters set successfully",
  CLUSTER_COMMAND_FAILED: "Cluster command failed",
} as const;

/** Matter LevelControl attribute range (0–254). */
export const MATTER_LEVEL_MAX = 254;

/** Hue in degrees (0–360) for conversion to Matter hue (0–254). */
export const HUE_DEGREES_MAX = 360;

/** Default endpoint ID for single-endpoint Matter devices. */
export const MATTER_LOCAL_TRANSPORT_DEFAULT_ENDPOINT = 1;

/** MQTT transport key for cloud connectivity. */
export const MQTT_TRANSPORT_KEY = "mqtt";

/** Local Matter control transport key. Local always takes priority over MQTT for control. */
export const MATTER_LOCAL_TRANSPORT_KEY = "matter_local";

/** Default device name for Matter nodes when no name is provided. */
export const DEFAULT_MATTER_DEVICE_NAME = "Matter Device";

/** Matter device type IDs (Matter spec) mapped to Rainmaker-style type for UI. */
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

/** Rainmaker CDF device types for endpoint-based device building. */
export const CDFDeviceType = {
  LIGHTBULB: "esp.device.lightbulb",
  SWITCH: "esp.device.switch",
} as const;

/** Rainmaker CDF param types for Matter attribute mapping. */
export const CDFParamType = {
  POWER: "esp.param.power",
  BRIGHTNESS: "esp.param.brightness",
  HUE: "esp.param.hue",
  SATURATION: "esp.param.saturation",
} as const;

/** Rainmaker CDF data types for param descriptors. */
export const CDFDataType = {
  BOOL: "bool",
  INT: "int",
} as const;

/** Rainmaker CDF UI types for param display. */
export const CDFUiType = {
  TOGGLE: "esp.ui.toggle",
  SLIDER: "esp.ui.slider",
} as const;

/** Rainmaker CDF param properties (read/write). */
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

/** Normalized param names for Matter local transport cluster command dispatch (lowercase). */
export const MATTER_LOCAL_TRANSPORT_PARAM_ALIAS = {
  POWER: "power",
  ON: "on",
  STATE: "state",
  BRIGHTNESS: "brightness",
  LEVEL: "level",
  HUE: "hue",
  SATURATION: "saturation",
  COLOR_TEMPERATURE: "colortemperature",
  CCT: "cct",
} as const;
