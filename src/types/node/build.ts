/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Types for building an ESP RM Matter CDF node from RMNG node + Matter endpoints.
 * The builder returns a payload compatible with app-side ESPCDFNode (identifier, id, type, devices, connectivityStatus, etc.).
 */

import type { ESPRMNGMatterNodeType } from "../../utils/constants";
import type { ESPRMNGMatterNodeConfigShape } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/ProcessMatter";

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
 * Minimal RMNG node shape accepted by buildESPRMNGMatterNode.
 * Structurally compatible with ESPRMNGNode from the base SDK, but kept as a
 * narrow input contract so callers can pass a plain node-like object.
 */
export interface ESPRMNGMatterNodeInput {
  nodeId?: string;
  config?: unknown;
  groupId?: string;
}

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
  /** Group ID. */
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
  /**
   * Authoritative node classification. When provided (e.g. resolved by
   * fromMatterMetaData via parseMatterNodeType), buildFrom uses it as the single
   * source of truth for nodeType; when omitted, buildFrom derives it from the
   * isMatterOnlyFallback hint. Keeps buildFrom the sole owner of nodeType.
   */
  nodeType?: ESPRMNGMatterNodeType;
  /** Factory for MQTT/cloud setValue (used when building from endpoints). */
  setValueFactory?: ESPRMNGMatterSetValueFactory;
  /** Factory for local Matter setValue (used for pure-Matter fallback). */
  matterSetValueFactory?: ESPRMNGMatterLocalSetValueFactory;
  /**
   * Pre-built registry nodeConfig (devices + services from cluster registry).
   * When omitted, {@link ESPRMNGMatterNode.buildFrom} builds it once and shares
   * across cdfPayload and SDK device instances.
   */
  registryNodeConfig?: ESPRMNGMatterNodeConfigShape;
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
  transportOrder: ESPRMNGMatterConnectivity["transportOrder"];
  availableTransports: ESPRMNGMatterConnectivity["availableTransports"];
  _raw: ESPRMNGMatterNodeInput;
}
