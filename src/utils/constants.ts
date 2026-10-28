/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { APIPathV1 } from "@espressif/rainmaker-neo-base-sdk";

/**
 * Matter-specific API paths built on {@link APIPathV1.group}.
 * Node-association verify/confirm paths use `APIPathV1` directly in helpers.
 */
export const MatterAPIPath = {
  groupMatterNoc: (groupId: string) =>
    `${APIPathV1.group(groupId)}/matter-nocs`,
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

/**
 * Group access type granted to the current user on a fabric-backed group
 * (mirrors the base SDK's `GroupUserAccessType` union values).
 */
export const GroupAccessTypes = {
  PRIMARY: "primary",
  SECONDARY: "secondary",
  SUBGROUP: "subgroup",
} as const;

/** Status values for Matter commissioning operations. */
export const MatterStatusTypes = {
  SUCCESS: "success",
  FAILED: "failed",
} as const;

/** Commissioning error codes. */
export const MatterCommissioningErrorCodes = {
  COMMISSIONING_REQUEST_FAILED: "COMMISSIONING_REQUEST_FAILED",
  INVALID_COMMISSIONING_STATE: "INVALID_COMMISSIONING_STATE",
  MISSING_FABRIC_CREDENTIALS: "MISSING_FABRIC_CREDENTIALS",
} as const;

/** Fabric management error codes. */
export const MatterFabricErrorCodes = {
  FABRIC_NOT_FOUND: "FABRIC_NOT_FOUND",
  FABRIC_CONVERSION_FAILED: "FABRIC_CONVERSION_FAILED",
} as const;

/** Custom Matter error class labels. */
export const MatterErrorLabels = {
  ESPRMNeoMatterValidationError: "ESPRMNeoMatterValidationError",
  ESPRMNeoMatterCommissioningError: "ESPRMNeoMatterCommissioningError",
  ESPRMNeoMatterFabricError: "ESPRMNeoMatterFabricError",
} as const;

/**
 * Message types for postMessage communication with the native platform.
 */
export const MatterPostMessageTypes = {
  COMMISSIONING_CONFIRMATION_REQUEST: "COMMISSIONING_CONFIRMATION_REQUEST",
  COMMISSIONING_CONFIRMATION_RESPONSE: "COMMISSIONING_CONFIRMATION_RESPONSE",
  ISSUE_NODE_NOC_RESPONSE: "ISSUE_NODE_NOC_RESPONSE",
  COMMISSIONING_COMPLETE: "COMMISSIONING_COMPLETE",
  RMNEO_ATTESTATION_CHALLENGE: "RMNEO_ATTESTATION_CHALLENGE",
  RMNEO_MATTER_ATTESTATION_DATA: "RMNEO_MATTER_ATTESTATION_DATA",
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

/** Error messages when Matter adapter is not configured. */
export const MatterAdapterError = {
  NOT_CONFIGURED:
    "Matter commissioning adaptor is not configured. Configure it via ESPRMNeoMatterBase.configure() or setMatterCommissioningAdaptor() before commissioning.",
  CONTROL_NOT_CONFIGURED:
    "Matter control adapter is not configured. Configure it via ESPRMNeoMatterBase.configure() for local Matter control.",
  SUBSCRIPTION_NOT_CONFIGURED:
    "Matter subscription adapter is not configured. Pass matterSubscriptionAdapter to ESPRMNeoMatterBase.configure() before initializeMatterSubscription().",
} as const;

/** Why the hybrid `matter_local` leg refused to serve a param read. */
export const MatterLocalReadDeclined = {
  /** A cloud leg is present, so the handler can and should fall through to it. */
  FALLING_BACK:
    "matter_local serves writes only for this node; falling back for reads",
  /**
   * No cloud leg to fall through to. The base SDK registers `mqtt` only once a
   * shadow reports the node online, so a launch with no network leaves
   * `matter_local` as the only transport — and a decline aimed at a fallback
   * that does not exist would surface as the user-visible error.
   */
  NO_CLOUD_TRANSPORT:
    "matter_local serves writes only for this node, and no cloud transport is available to read from",
} as const;

/** Subscription channel ID for Matter local attribute subscriptions. */
export const MatterSubscriptionChannelIds = {
  MATTER: "matter",
} as const;

/** The base SDK's AWS IoT shadow channel id (a derived node listens on both). */
export const SHADOW_SUBSCRIPTION_CHANNEL_ID = "mqtt";

/** Event type for RMNeo node params changed (Matter attribute updates). */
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
 * - `rmneoMatter`: RMNeo cloud node with Matter support
 */
export enum ESPRMNeoMatterNodeType {
  pureMatter = "pure_matter",
  rmneoMatter = "rmneo_matter",
}

/** Node types that support Matter subscriptions. */
export const MatterNodeTypes = {
  PURE_MATTER: ESPRMNeoMatterNodeType.pureMatter,
  RMNEO_MATTER: ESPRMNeoMatterNodeType.rmneoMatter,
  RAINMAKER_MATTER: "rainmaker_matter",
} as const;

/** Error messages for ESPRMNeoFabric method validation. */
export const FabricValidationErrorMessages = {
  GROUP_ID_REQUIRED_ADD_NODE:
    "groupId is required on ESPRMNeoFabric to add node to fabric",
  GROUP_ID_REQUIRED_CONFIRM_MAPPING:
    "groupId is required on ESPRMNeoFabric to confirm user-node mapping",
  GROUP_ID_REQUIRED_GET_CSR_NONCE:
    "groupId is required on ESPRMNeoFabric to get CSR nonce",
  REQUEST_ID_NOCSR_ATTESTATION_REQUIRED:
    "requestId, nocsrElements, attestationChallenge and attestationSignature are required",
  REQUEST_ID_CHALLENGE_NODE_ID_REQUIRED:
    "requestId, challengeResponse and nodeId are required for verifyNodeAssociation",
  REQUEST_ID_REQUIRED: "requestId is required for confirmUserNodeMapping",
  GROUP_ID_REQUIRED_GET_FABRIC_DETAILS:
    "groupId is required on ESPRMNeoFabric to get fabric details",
  GROUP_ID_REQUIRED_CONVERT_TO_FABRIC:
    "groupId is required to convert group to Matter fabric",
  GROUP_ID_REQUIRED_NODE_CONFIG:
    "groupId is required on ESPRMNeoFabric for node config operations",
  NODE_ID_REQUIRED_NODE_CONFIG: "nodeId is required for node config operations",
} as const;

/**
 * Default capability sent when confirming user-node mapping.
 * "matter" = node is on the group's Matter fabric (RMNeo API schema NodeCapabilityInfo:
 * rmneo|matter). The matter capability is the correct default for the Matter assoc flow for
 * pure-Matter node.
 */
export const DEFAULT_CONFIRM_CAPABILITY = "matter";

/** Default retry policy for confirmUserNodeMappingWithRetry (cloud eventual consistency). */
export const CONFIRM_RETRY_MAX_ATTEMPTS = 3;
export const CONFIRM_RETRY_DELAY_MS = 2000;

/** Reported when an earlier confirm already consumed the single-use request. */
export const CONFIRM_ALREADY_CONFIRMED_MESSAGE = "already confirmed";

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

/** Keys used in RMNeo node config for Matter endpoint structure. */
export const NodeConfigKeys = {
  ENDPOINTS: "endpoints",
  CLUSTERS: "clusters",
  SERVERS: "servers",
  CLIENTS: "clients",
} as const;

/** Radix for parsing endpoint/cluster IDs (hex vs decimal). */
export const PARSE_RADIX = {
  HEX: 16,
  DECIMAL: 10,
} as const;

/** Prefix for hex string IDs in config (e.g. "0x0001"). */
export const HEX_PREFIX = "0x";

/** `data_model` value for the RMNeo pure-Matter node config payload. */
export const MATTER_NODE_CONFIG_DATA_MODEL = "matter" as const;

/** Error messages for ESPRMNeoUser method validation. */
export const UserValidationErrorMessages = {
  GROUP_ID_REQUIRED_GET_FABRIC_BY_ID: "groupId is required for getFabricById",
  NAME_REQUIRED_GET_FABRIC_BY_NAME: "name is required for getFabricByName",
  GROUP_ID_REQUIRED_PREPARE_FABRIC:
    "groupId is required for prepareFabricForMatterCommissioning",
} as const;

/** Request body keys for createNewFabric (API snake_case). */
export const CreateNewFabricBodyKeys = {
  GROUP_NAME: "group_name",
  CAPABILITIES: "capabilities",
} as const;

/** Capability value for creating a Matter-enabled fabric. */
export const CREATE_FABRIC_CAPABILITY_MATTER = "matter";

/** Local Matter control transport key. Local always takes priority over MQTT for control. */
export const MATTER_LOCAL_TRANSPORT_KEY = "matter_local";

/**
 * Clusters whose compiled params are filtered by the attribute list the device
 * advertises — and therefore the only clusters worth an `AttributeList` read
 * when the topology is recovered from the device.
 *
 * ColorControl (0x300) is the one registry cluster whose params (Hue /
 * Saturation / CCT) are FEATURE-gated on real hardware: an XY- or CCT-only
 * light carries the cluster but not the Hue/Saturation attributes.
 */
export const MATTER_ATTRIBUTE_GATED_CLUSTER_IDS: readonly number[] = [0x300];

/**
 * Color Control (0x300) ids for the XY-compound color backing: a hue or
 * saturation param on an XY-only light derives from the (CurrentX, CurrentY)
 * pair and writes through MoveToColor — neither is a per-attribute mapping,
 * so these live here rather than in the app registry.
 */
export const MatterXyColorControl = {
  CLUSTER_ID: 0x300,
  CURRENT_HUE_ATTRIBUTE: 0x0,
  CURRENT_SATURATION_ATTRIBUTE: 0x1,
  CURRENT_X_ATTRIBUTE: 0x3,
  CURRENT_Y_ATTRIBUTE: 0x4,
  MOVE_TO_COLOR_COMMAND_ID: 0x7,
  /** Hue assumed when a saturation write lands before any state is known. */
  DEFAULT_HUE_DEG: 0,
  /** Saturation assumed when a hue write lands before any state is known. */
  DEFAULT_SATURATION_PCT: 100,
} as const;

/**
 * Descriptor cluster reads that recover a node's endpoint topology from the
 * device itself — for a hybrid whose commissioning metadata was captured on
 * another phone, so this one has none. `ATTRIBUTE_LIST` is the global
 * attribute every cluster carries.
 */
export const MatterDescriptorRead = {
  CLUSTER_ID: 0x1d,
  DEVICE_TYPE_LIST: 0x0,
  SERVER_LIST: 0x1,
  PARTS_LIST: 0x3,
  ATTRIBUTE_LIST: 0xfffb,
  ROOT_ENDPOINT_ID: 0,
} as const;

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

/** Default config values for pure-Matter fallback nodes (no cloud config). */
export const PureMatterFallbackConfig = {
  CONFIG_VERSION: "0",
  TYPE: "pure_matter",
  MODEL: "Matter",
  FIRMWARE_VERSION: "unknown",
} as const;

/** RMNeo param `properties` values for Matter cluster params. */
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
  DEVICE_TRANSFORM_FAILURE: "DEVICE_TRANSFORM_FAILURE",
} as const;

/** Service type for root endpoint metadata clusters. */
export const MatterMetadataServiceName = "Matter Metadata";

/** Service type for root endpoint metadata clusters. */
export const MatterMetadataServiceType = "matter.metadata";
