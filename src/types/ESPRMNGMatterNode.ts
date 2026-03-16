/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Types for building an ESP RM Matter CDF node from RMNG node + Matter endpoints.
 * The builder returns a payload compatible with app-side ESPCDFNode (identifier, id, type, devices, connectivityStatus, etc.).
 */

/** Factory for MQTT/cloud setValue: (nodeId, groupId, deviceName, paramName) => (value) => Promise<void> */
export type ESPRMNGMatterSetValueFactory = (
  nodeId: string,
  groupId: string,
  deviceName: string,
  paramName: string
) => (value: unknown) => Promise<void>;

/** Factory for local Matter setValue: (deviceName, paramName) => (value) => Promise<void> */
export type ESPRMNGMatterLocalSetValueFactory = (
  deviceName: string,
  paramName: string
) => (value: unknown) => Promise<void>;

/**
 * Minimal RMNG node shape used by buildESPRMNGMatterNode (compatible with ESPRMNGNode from base SDK).
 * @deprecated Prefer using ESPRMNGNode from base SDK; ESPRMNGMatterNode now extends ESPRMNGNode.
 */
export interface ESPRMNGMatterNodeInput {
  nodeId?: string;
  config?: unknown;
  groupId?: string;
}

/**
 * Matter endpoint descriptor for cluster/endpoint methods on ESPRMNGMatterNode.
 * Populated from config.config.endpoints (RMNG) or matterMetadata.endpoints (pure-Matter).
 */
export interface ESPRMNGMatterEndpointInterface {
  endpointId: number;
  serverClusters?: number[];
  clientClusters?: number[];
  deviceType?: number;
}

/** Standard Matter cluster IDs for use with hasCluster/getEndpointWithCluster (aligned with MatterClusterId in utils/constants). */
export const ESPRMNGMatterClusterId = {
  ON_OFF: 6,
  LEVEL_CONTROL: 8,
  COLOR_CONTROL: 768,
  TEMPERATURE_MEASUREMENT: 1026,
} as const;
export type ESPRMNGMatterClusterId = (typeof ESPRMNGMatterClusterId)[keyof typeof ESPRMNGMatterClusterId];

/** Matter metadata shape (from app-level discovery or commissioning). */
export interface ESPRMNGMatterMetadataShape {
  deviceType?: number;
  deviceName?: string;
  endpoints?: { endpointId?: number; serverClusters?: number[]; clientClusters?: number[]; deviceType?: number }[];
}

/** Options for building an ESPRMNGMatterNode payload. */
export interface ESPRMNGMatterNodeBuildOptions {
  /** Adapter/identifier for the CDF node (e.g. "esprmng-matter-base"). */
  identifier: string;
  /** Group ID (RainMaker group). */
  groupId?: string;
  /** Cached param values per device. */
  storedParams?: Record<string, unknown>;
  /** Raw shadow for connectivity (state.reported.online). */
  rawShadow?: unknown;
  /** Matter metadata for pure-Matter fallback (deviceType, endpoints, deviceName). */
  matterMetadata?: ESPRMNGMatterMetadataShape | Record<string, unknown>;
  /** Matter node ID (hex) from commissioning. */
  matterNodeId?: string;
  /** When true, create a generic Matter device when no config/endpoints. */
  isMatterOnlyFallback?: boolean;
  /** Factory for MQTT/cloud setValue (used when building from endpoints). */
  setValueFactory?: ESPRMNGMatterSetValueFactory;
  /** Factory for local Matter setValue (used for pure-Matter fallback). */
  matterSetValueFactory?: ESPRMNGMatterLocalSetValueFactory;
}

/** Connectivity and transport derived from shadow. */
export interface ESPRMNGMatterConnectivity {
  isConnected: boolean;
  transportOrder: string[];
  availableTransports: Record<string, { type: string; metadata?: Record<string, unknown> }>;
}

/** Param descriptor (name, type, value, operations) – structure compatible with CDF device params. */
export interface ESPRMNGMatterNodeParam {
  name: string;
  type?: string;
  value?: unknown;
  dataType?: string;
  properties?: string[];
  bounds?: Record<string, unknown>;
  uiType?: string;
  operations?: { setValue: (value: unknown) => Promise<void> };
  _raw?: unknown;
}

/** Device descriptor – structure compatible with CDF devices. */
export interface ESPRMNGMatterNodeDevice {
  name: string;
  type: string;
  params: ESPRMNGMatterNodeParam[];
  displayName?: string;
  operations?: { getParams: () => Promise<ESPRMNGMatterNodeParam[]> };
  _raw?: unknown;
}

/**
 * Payload returned by buildESPRMNGMatterNode. The app can pass this to
 * new ESPCDFNode({ ...payload, operations }) after attaching node-level operations.
 */
export interface ESPRMNGMatterNodePayload {
  identifier: string;
  id: string;
  type: "pure_matter" | "rmng matter node";
  nodeConfig?: {
    configVersion?: string;
    info?: { name?: string; type?: string; model?: string; firmwareVersion?: string };
  };
  devices: ESPRMNGMatterNodeDevice[];
  services: unknown[];
  connectivityStatus: { isConnected: boolean; lastConnectionTimestamp: number };
  metadata?: Record<string, unknown>;
  isPrimaryUser?: boolean;
  transportOrder: string[];
  availableTransports: Record<string, { type: string; metadata?: Record<string, unknown> }>;
  _raw: ESPRMNGMatterNodeInput;
}
