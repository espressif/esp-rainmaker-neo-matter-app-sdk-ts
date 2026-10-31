/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import {
  raiseNodeConfig,
  raisingInputFromEndpointTree,
  type DerivedNodeConfig,
} from "../../mapping/raise";
import type {
  ESPRMNeoMatterNodeConfigCluster,
  ESPRMNeoMatterNodeConfigEndpoint,
  ESPRMNeoMatterNodeConfigPayload,
  ESPRMNeoNodeConfigWritePayload,
} from "../../types/io/input";
import {
  MATTER_NODE_CONFIG_DATA_MODEL,
  NodeConfigKeys,
  PureMatterFallbackConfig,
} from "../../utils/constants";
import { formatHexId, parseHexId } from "../../utils/helpers/hexId";

/** Optional info overrides for {@link buildMatterNodeConfigPayload}. */
export interface MatterNodeConfigInfoOverrides {
  name?: string;
  type?: string;
  fwVersion?: string;
  model?: string;
}

const DEVICE_TYPE_HEX_WIDTH = 4;

/** Normalizes a cluster/attribute/endpoint id (number, "6", "0x6", or a list) to "0x…". */
function toHexId(value: unknown, padTo = 0): string | undefined {
  const numeric = parseHexId(value);
  return numeric === undefined ? undefined : formatHexId(numeric, padTo);
}

/**
 * Compresses one cluster collection into the swagger map shape. Native ships
 * two shapes: an ARRAY of cluster ids (Android confirm payload —
 * `servers: [6, 8]`) and a MAP keyed by cluster id with attribute lists
 * (`servers: {"0x6": {attributes: ["0x0"]}}`). Both are tolerated.
 */
function compressClusters(
  raw: unknown
): Record<string, ESPRMNeoMatterNodeConfigCluster> | undefined {
  if (Array.isArray(raw)) {
    const out: Record<string, ESPRMNeoMatterNodeConfigCluster> = {};
    for (const id of raw) {
      const hexId = toHexId(id);
      if (hexId) {
        out[hexId] = {};
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  if (raw && typeof raw === "object") {
    const out: Record<string, ESPRMNeoMatterNodeConfigCluster> = {};
    for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
      const hexId = toHexId(id);
      if (!hexId) {
        continue;
      }
      const attributes = (entry as { attributes?: unknown } | undefined)
        ?.attributes;
      const a = Array.isArray(attributes)
        ? attributes
            .map((attr) => toHexId(attr))
            .filter((attr): attr is string => Boolean(attr))
        : undefined;
      out[hexId] = a && a.length > 0 ? { a } : {};
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return undefined;
}

/**
 * Converts native commissioning metadata (`metadata.Matter` — the verbose
 * endpoint topology the native layer builds from its post-commissioning probe)
 * into the compressed node-config payload the RMNeo cloud stores:
 * `{data_model:"matter", info, endpoints:{"0x1":{dt, c:{s,c}}}}`.
 */
export function buildMatterNodeConfigPayload(
  matterMeta: Record<string, unknown>,
  info?: MatterNodeConfigInfoOverrides
): ESPRMNeoMatterNodeConfigPayload {
  const endpoints: Record<string, ESPRMNeoMatterNodeConfigEndpoint> = {};
  const rawEndpoints = matterMeta?.[NodeConfigKeys.ENDPOINTS];

  if (rawEndpoints && typeof rawEndpoints === "object") {
    for (const [endpointKey, rawEndpoint] of Object.entries(
      rawEndpoints as Record<string, unknown>
    )) {
      const endpointId = toHexId(endpointKey);
      if (!endpointId || !rawEndpoint || typeof rawEndpoint !== "object") {
        continue;
      }
      const endpointRecord = rawEndpoint as Record<string, unknown>;
      const compressed: ESPRMNeoMatterNodeConfigEndpoint = {};

      const dt = toHexId(
        endpointRecord.deviceType ?? endpointRecord.dt,
        DEVICE_TYPE_HEX_WIDTH
      );
      if (dt) {
        compressed.dt = dt;
      }

      const clusters =
        (endpointRecord[NodeConfigKeys.CLUSTERS] as
          | Record<string, unknown>
          | undefined) ?? endpointRecord;
      const servers = compressClusters(clusters?.[NodeConfigKeys.SERVERS]);
      const clients = compressClusters(clusters?.[NodeConfigKeys.CLIENTS]);
      if (servers || clients) {
        compressed.c = {
          ...(servers ? { s: servers } : {}),
          ...(clients ? { c: clients } : {}),
        };
      }

      endpoints[endpointId] = compressed;
    }
  }

  const deviceName =
    typeof matterMeta?.deviceName === "string"
      ? matterMeta.deviceName
      : undefined;
  const softwareVersionString =
    typeof matterMeta?.softwareVersionString === "string"
      ? matterMeta.softwareVersionString
      : typeof matterMeta?.softwareVersion === "string"
        ? matterMeta.softwareVersion
        : undefined;

  return {
    data_model: MATTER_NODE_CONFIG_DATA_MODEL,
    info: {
      name: info?.name ?? deviceName,
      type: info?.type ?? PureMatterFallbackConfig.TYPE,
      fw_version:
        info?.fwVersion ??
        softwareVersionString ??
        PureMatterFallbackConfig.FIRMWARE_VERSION,
      model: info?.model ?? PureMatterFallbackConfig.MODEL,
    },
    endpoints,
  };
}

/**
 * Raises a *derived* RainMaker Neo node config from the same native metadata:
 * the endpoint tree goes through the attribute<->param mapping (see
 * `src/mapping/raise.ts`) and comes out as `devices[]` with standard param
 * types, `data_model: "default"` and `origin: {type: "derived", source: "matter",
 * mapping_version}`. Info overrides win over what the metadata carries.
 */
export function buildDerivedNodeConfigPayload(
  matterMeta: Record<string, unknown>,
  info?: MatterNodeConfigInfoOverrides
): DerivedNodeConfig {
  const input = raisingInputFromEndpointTree(matterMeta);
  const { config } = raiseNodeConfig(input, undefined, {
    includeIdentify: ESPRMNeoMatterBase.includeIdentify,
  });
  if (info?.name) config.info.name = info.name;
  if (info?.fwVersion) config.info.fw_version = info.fwVersion;
  if (info?.model) config.info.model = info.model;
  // Same node type/model fallbacks as the pass-through payload, so app code keyed
  // on `info.type === "pure_matter"` behaves the same for either config form.
  config.info.type = info?.type ?? PureMatterFallbackConfig.TYPE;
  config.info.model = config.info.model ?? PureMatterFallbackConfig.MODEL;
  config.info.fw_version =
    config.info.fw_version ?? PureMatterFallbackConfig.FIRMWARE_VERSION;
  return config;
}

/**
 * The config to PUT for a pure Matter node, in whichever form the SDK is
 * configured for (`ESPRMNeoMatterBaseConfig.derivedNodeConfig`): the derived
 * RainMaker Neo config, or the Matter pass-through by default. Every writer —
 * post-confirm push and the app's pending-config re-push alike — goes through
 * here so the two never disagree.
 */
export function buildNodeConfigPayload(
  matterMeta: Record<string, unknown>,
  info?: MatterNodeConfigInfoOverrides
): ESPRMNeoNodeConfigWritePayload {
  return ESPRMNeoMatterBase.derivedNodeConfig
    ? buildDerivedNodeConfigPayload(matterMeta, info)
    : buildMatterNodeConfigPayload(matterMeta, info);
}
