/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterNodeInput,
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodePayload,
  ESPRMNGMatterNodeDevice,
  ESPRMNGMatterMetadataShape,
} from "../../../types/node";
import {
  MQTT_TRANSPORT_KEY,
  MATTER_LOCAL_TRANSPORT_KEY,
  DEFAULT_MATTER_DEVICE_NAME,
  BuildMatterNodePayloadType,
  PureMatterFallbackConfig,
  BuildMatterNodeMetadataKeys,
  NodeConfigKeys,
} from "../../../utils/constants";
import type { ESPRMNGMatterMetadataInterface } from "../../../types/node/api";
import {
  buildCdfPayloadFromMatterMetadata,
  hasRegistryStyleEndpoints,
} from "../TransformMatterNodeDetails/mapMatterMetadataToCdf";
import { buildNodeConfig } from "../TransformMatterNodeDetails/ProcessMatter";
import { getConnectivityFromShadow } from "./GetConnectivityFromShadow";
import { buildDevicesFromEndpoints } from "./BuildDevicesFromEndpoints";
import { buildDevicesFromMatterMetadata } from "./BuildDevicesFromMatterMetadata";

const logger = new Logger("BuildESPRMNGMatterNode");

/** Config info shape extracted from node config. */
interface ConfigInfo {
  name?: string;
  type?: string;
  model?: string;
  firmware_version?: string;
}

/** Parsed config context for buildESPRMNGMatterNode. */
interface ParsedConfigContext {
  inner: Record<string, unknown> | undefined;
  hasConfig: boolean;
  hasEndpoints: boolean;
  info: ConfigInfo;
}

/** Connectivity and transport state during build. */
interface ConnectivityState {
  isConnected: boolean;
  lastConnectionTimestamp: number;
  transportOrder: string[];
  availableTransports: Record<string, { type: string; metadata?: Record<string, unknown> }>;
}

/**
 * Normalizes node input to ESPRMNGMatterNodeInput.
 *
 * @param node - ESPRMNGNode or ESPRMNGMatterNodeInput.
 * @returns Normalized ESPRMNGMatterNodeInput.
 */
function normalizeNodeInput(
  node: ESPRMNGNode | ESPRMNGMatterNodeInput
): ESPRMNGMatterNodeInput {
  const isFullNode =
    "nodeId" in node && "config" in node && "groupId" in node;
  return isFullNode
    ? { nodeId: node.nodeId, config: node.config, groupId: node.groupId }
    : (node as ESPRMNGMatterNodeInput);
}

/**
 * Extracts config context (inner config, flags, info) from node input.
 *
 * @param nodeInput - Normalized node input.
 * @returns Parsed config context.
 */
function parseConfigContext(nodeInput: ESPRMNGMatterNodeInput): ParsedConfigContext {
  const config = nodeInput.config as Record<string, unknown> | undefined;
  const inner = (config?.config ?? config) as Record<string, unknown> | undefined;
  const innerObj = inner && typeof inner === "object" ? inner : undefined;

  const hasConfig =
    innerObj != null && innerObj.devices != null;
  const hasEndpoints =
    innerObj != null && innerObj.endpoints != null;

  const innerInfo = innerObj?.info as ConfigInfo | undefined;
  const configInfo = config?.info as ConfigInfo | undefined;
  const info: ConfigInfo = innerInfo ?? configInfo ?? {};

  return { inner: innerObj, hasConfig, hasEndpoints, info };
}

/**
 * Builds initial connectivity and transport state from raw shadow.
 *
 * @param rawShadow - Raw shadow for connectivity.
 * @returns Connectivity state (default MQTT if no shadow).
 */
function buildInitialConnectivityState(
  rawShadow: unknown
): ConnectivityState {
  const defaultTransports: Record<string, { type: string; metadata?: Record<string, unknown> }> = {
    [MQTT_TRANSPORT_KEY]: { type: MQTT_TRANSPORT_KEY, metadata: {} },
  };

  if (!rawShadow) {
    return {
      isConnected: false,
      lastConnectionTimestamp: 0,
      transportOrder: [],
      availableTransports: defaultTransports,
    };
  }

  const conn = getConnectivityFromShadow(rawShadow);
  return {
    isConnected: conn.isConnected,
    lastConnectionTimestamp: conn.isConnected ? Date.now() : 0,
    transportOrder: conn.transportOrder,
    availableTransports: conn.availableTransports,
  };
}

function resolveMatterMetadataForBuild(
  ctx: ParsedConfigContext,
  options: ESPRMNGMatterNodeBuildOptions
): ESPRMNGMatterMetadataInterface | undefined {
  if (options.matterMetadata && typeof options.matterMetadata === "object") {
    const recordMeta = options.matterMetadata as ESPRMNGMatterMetadataInterface;
    if (hasRegistryStyleEndpoints(recordMeta)) {
      return recordMeta;
    }
  }

  if (
    ctx.hasEndpoints &&
    typeof ctx.inner === "object" &&
    ctx.inner?.endpoints &&
    typeof ctx.inner.endpoints === "object" &&
    !Array.isArray(ctx.inner.endpoints)
  ) {
    const info = ctx.info;
    return {
      deviceName: info?.name,
      endpoints: ctx.inner.endpoints as ESPRMNGMatterMetadataInterface["endpoints"],
    };
  }

  if (options.matterMetadata && typeof options.matterMetadata === "object") {
    return options.matterMetadata as ESPRMNGMatterMetadataInterface;
  }

  return undefined;
}

interface ResolvedDevicesAndServices {
  devices: ESPRMNGMatterNodeDevice[];
  services: Record<string, unknown>[];
}

/**
 * Resolves devices and services from registry transform, endpoints, or Matter metadata fallback.
 *
 * @param ctx - Parsed config context.
 * @param options - Build options.
 * @param rawNodeId - Node ID.
 * @param rawGroupId - Group ID.
 * @param connectivityState - Current connectivity state (may be updated).
 * @returns Resolved devices and services arrays.
 */
function resolveDevicesAndServices(
  ctx: ParsedConfigContext,
  options: ESPRMNGMatterNodeBuildOptions,
  rawNodeId: string,
  rawGroupId: string,
  connectivityState: ConnectivityState
): ResolvedDevicesAndServices {
  let devices: ESPRMNGMatterNodeDevice[] = [];
  let services: Record<string, unknown>[] = [];
  const storedParams = options.storedParams as Record<string, unknown> | undefined;
  const matterMeta = resolveMatterMetadataForBuild(ctx, options);

  if (matterMeta && hasRegistryStyleEndpoints(matterMeta)) {
    const registryNodeConfig =
      options.registryNodeConfig ?? buildNodeConfig(matterMeta);
    if (registryNodeConfig) {
      const cdfPayload = buildCdfPayloadFromMatterMetadata(
        matterMeta,
        options,
        rawNodeId,
        rawGroupId,
        registryNodeConfig
      );
      devices = cdfPayload.devices;
      services = cdfPayload.services;
      if (devices.length > 0 || services.length > 0) {
        if (!connectivityState.isConnected) {
          connectivityState.isConnected = true;
          connectivityState.lastConnectionTimestamp = Date.now();
        }
        connectivityState.transportOrder = [MATTER_LOCAL_TRANSPORT_KEY, MQTT_TRANSPORT_KEY];
        connectivityState.availableTransports[MATTER_LOCAL_TRANSPORT_KEY] = {
          type: MATTER_LOCAL_TRANSPORT_KEY,
          metadata: {},
        };
        return { devices, services };
      }
    }
  }

  const hasMatterMeta =
    options.matterMetadata != null && typeof options.matterMetadata === "object";

  if (
    ctx.hasEndpoints &&
    options.setValueFactory &&
    typeof ctx.inner === "object" &&
    ctx.inner != null
  ) {
    const endpoints = ctx.inner.endpoints as Record<
      string,
      { clusters?: { servers?: Record<string, unknown> }; [key: string]: unknown }
    >;
    devices = buildDevicesFromEndpoints(
      endpoints,
      ctx.info,
      rawNodeId,
      rawGroupId,
      options.setValueFactory,
      storedParams
    );
    if (!connectivityState.isConnected) {
      connectivityState.isConnected = true;
      connectivityState.lastConnectionTimestamp = Date.now();
    }
    connectivityState.transportOrder = [MATTER_LOCAL_TRANSPORT_KEY, MQTT_TRANSPORT_KEY];
    connectivityState.availableTransports[MATTER_LOCAL_TRANSPORT_KEY] = {
      type: MATTER_LOCAL_TRANSPORT_KEY,
      metadata: {},
    };
  }

  if (devices.length === 0 && hasMatterMeta && options.matterMetadata) {
    devices = buildDevicesFromMatterMetadata(
      options.matterMetadata,
      storedParams,
      options.matterNodeId,
      options.matterSetValueFactory
    );
  } else if (devices.length === 0 && options.isMatterOnlyFallback) {
    devices = buildDevicesFromMatterMetadata(
      { deviceName: DEFAULT_MATTER_DEVICE_NAME },
      storedParams,
      options.matterNodeId,
      options.matterSetValueFactory
    );
  }

  return { devices, services };
}

/**
 * Applies transport and connectivity updates for pure-Matter fallback or RMNG+Matter.
 *
 * @param isPureMatterFallback - Whether this is a pure-Matter fallback node.
 * @param hasDevicesOrEndpoints - Whether we have devices or endpoints.
 * @param connectivityState - State to update.
 */
function applyTransportAndConnectivity(
  isPureMatterFallback: boolean,
  hasDevicesOrEndpoints: boolean,
  connectivityState: ConnectivityState
): void {
  if (isPureMatterFallback) {
    connectivityState.transportOrder = [MATTER_LOCAL_TRANSPORT_KEY];
    connectivityState.availableTransports = {
      [MATTER_LOCAL_TRANSPORT_KEY]: {
        type: MATTER_LOCAL_TRANSPORT_KEY,
        metadata: {},
      },
    };
    connectivityState.isConnected = true;
    connectivityState.lastConnectionTimestamp = Date.now();
  } else if (hasDevicesOrEndpoints) {
    connectivityState.availableTransports[MATTER_LOCAL_TRANSPORT_KEY] = {
      type: MATTER_LOCAL_TRANSPORT_KEY,
      metadata: {},
    };
    connectivityState.transportOrder = [MATTER_LOCAL_TRANSPORT_KEY, MQTT_TRANSPORT_KEY];
    if (
      !connectivityState.isConnected &&
      connectivityState.transportOrder.includes(MQTT_TRANSPORT_KEY)
    ) {
      connectivityState.isConnected = true;
      connectivityState.lastConnectionTimestamp = Date.now();
    }
  }
}

/**
 * Builds metadata object for the payload.
 *
 * @param options - Build options.
 * @param isPureMatterFallback - Whether this is a pure-Matter fallback node.
 * @returns Metadata record or undefined if empty.
 */
function buildPayloadMetadata(
  options: ESPRMNGMatterNodeBuildOptions,
  isPureMatterFallback: boolean
): Record<string, unknown> | undefined {
  const metadata: Record<string, unknown> = {};
  if (options.groupId) metadata[BuildMatterNodeMetadataKeys.GROUP_ID] = options.groupId;
  if (options.matterNodeId) {
    metadata[BuildMatterNodeMetadataKeys.MATTER_NODE_ID] = options.matterNodeId;
  }
  if (isPureMatterFallback && options.matterMetadata) {
    metadata[BuildMatterNodeMetadataKeys.MATTER] = {
      ...options.matterMetadata,
      ...(options.matterNodeId && { matterNodeId: options.matterNodeId }),
    };
  }
  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

/**
 * Builds nodeConfig section for the payload.
 *
 * @param ctx - Parsed config context.
 * @param nodeName - Resolved node name.
 * @param isPureMatterFallback - Whether this is a pure-Matter fallback node.
 * @returns Node config or undefined.
 */
function buildNodeConfigSection(
  ctx: ParsedConfigContext,
  nodeName: string,
  isPureMatterFallback: boolean
): ESPRMNGMatterNodePayload["nodeConfig"] {
  if (ctx.inner) {
    return {
      configVersion: ctx.inner[NodeConfigKeys.CONFIG_VERSION] as string | undefined,
      info: {
        name: nodeName,
        type: ctx.info?.type,
        model: ctx.info?.model,
        firmwareVersion: ctx.info?.firmware_version,
      },
    };
  }
  if (isPureMatterFallback) {
    return {
      configVersion: PureMatterFallbackConfig.CONFIG_VERSION,
      info: {
        name: nodeName,
        type: PureMatterFallbackConfig.TYPE,
        model: PureMatterFallbackConfig.MODEL,
        firmwareVersion: PureMatterFallbackConfig.FIRMWARE_VERSION,
      },
    };
  }
  return undefined;
}

/**
 * Builds an ESP RM Matter node payload from an RMNG node.
 * Use when the node has cloud config with endpoints (data_model: "matter") or Matter-only metadata.
 * The app should attach node-level operations (delete, setMultipleParams, etc.) and then
 * construct ESPCDFNode: new ESPCDFNode({ ...payload, operations }).
 * Prefer ESPRMNGMatterNode.buildFrom(node, options) to get an ESPRMNGMatterNode instance extending ESPRMNGNode.
 *
 * @param node - ESPRMNGNode or ESPRMNGMatterNodeInput.
 * @param options - Build options (identifier, groupId, storedParams, rawShadow, matterMetadata, etc.).
 * @returns CDF-compatible payload for ESPCDFNode.
 */
export function buildESPRMNGMatterNode(
  node: ESPRMNGNode | ESPRMNGMatterNodeInput,
  options: ESPRMNGMatterNodeBuildOptions
): ESPRMNGMatterNodePayload {
  logger.debug("buildESPRMNGMatterNode called", {
    nodeId: "nodeId" in node ? node.nodeId : undefined,
    groupId: options.groupId,
  });

  const nodeInput = normalizeNodeInput(node);
  const rawNodeId = nodeInput.nodeId ?? "";
  const rawGroupId = options.groupId ?? nodeInput.groupId ?? "";
  const ctx = parseConfigContext(nodeInput);

  const hasMatterMeta =
    options.matterMetadata != null && typeof options.matterMetadata === "object";
  const isPureMatterFallback =
    !ctx.hasConfig &&
    !ctx.hasEndpoints &&
    (hasMatterMeta || Boolean(options.isMatterOnlyFallback));

  const connectivityState = buildInitialConnectivityState(options.rawShadow);
  const { devices, services } = resolveDevicesAndServices(
    ctx,
    options,
    rawNodeId,
    rawGroupId,
    connectivityState
  );

  applyTransportAndConnectivity(
    isPureMatterFallback,
    devices.length > 0 || services.length > 0 || ctx.hasEndpoints,
    connectivityState
  );

  const nodeId =
    nodeInput.nodeId ?? (ctx.inner?.[NodeConfigKeys.NODE_ID] as string) ?? "";
  const nodeName =
    ctx.info?.name ??
    (nodeInput.config as Record<string, string>)?.name ??
    (options.matterMetadata as ESPRMNGMatterMetadataShape)?.deviceName ??
    nodeId;

  const payload: ESPRMNGMatterNodePayload = {
    identifier: options.identifier,
    id: nodeId,
    type: isPureMatterFallback
      ? BuildMatterNodePayloadType.PURE_MATTER
      : BuildMatterNodePayloadType.RMNG_MATTER_NODE,
    nodeConfig: buildNodeConfigSection(ctx, nodeName, isPureMatterFallback),
    devices,
    services,
    connectivityStatus: {
      isConnected: connectivityState.isConnected,
      lastConnectionTimestamp: connectivityState.lastConnectionTimestamp,
    },
    metadata: buildPayloadMetadata(options, isPureMatterFallback),
    isPrimaryUser: true,
    transportOrder: connectivityState.transportOrder,
    availableTransports: connectivityState.availableTransports,
    _raw: nodeInput,
  };

  logger.debug("buildESPRMNGMatterNode completed", {
    nodeId,
    deviceCount: devices.length,
  });
  return payload;
}
