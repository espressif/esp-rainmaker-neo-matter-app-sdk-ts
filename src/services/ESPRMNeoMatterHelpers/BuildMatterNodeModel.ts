/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPRMNeoDeviceAPI,
  ESPRMNeoParamAPI,
  ESPRMNeoServiceAPI,
  NodeConfigAPI,
} from "@espressif/rainmaker-neo-base-sdk";
import type {
  ESPRMNeoMatterEndpoint,
  ESPRMNeoMatterNodeContext,
  ESPRMNeoMatterNodeModel,
  ESPRMNeoMatterParamAddress,
} from "../../types/node";
import type {
  ESPRMNeoMatterNodeConfigCluster,
  ESPRMNeoMatterNodeConfigPayload,
} from "../../types/io/input";
import type { ClusterParamOption } from "../../config/cluster.types";
import { getClusterRegistryEntry } from "../../config/clusterRegistry";
import {
  MATTER_ATTRIBUTE_GATED_CLUSTER_IDS,
  MATTER_NODE_CONFIG_DATA_MODEL,
  MatterXyColorControl,
  MatterClusterSide,
  MatterMetadataServiceName,
  MatterMetadataServiceType,
  MatterParamProperty,
  MatterTransformErrorCodes,
  NodeConfigKeys,
  PureMatterFallbackConfig,
} from "../../utils/constants";
import { failSafeBuildAll } from "../../utils/transformErrorHandling";
import { formatHexId, parseHexId } from "../../utils/helpers/hexId";

const ON_OFF_CLUSTER_ID = 0x6;
const RAW_PARAM_DATA_TYPE = "string";

function parseClusterMap(
  raw: Record<string, ESPRMNeoMatterNodeConfigCluster> | undefined
): { ids: number[]; attributes: Record<number, number[]> } {
  const ids: number[] = [];
  const attributes: Record<number, number[]> = {};
  if (!raw) {
    return { ids, attributes };
  }
  for (const [clusterKey, cluster] of Object.entries(raw)) {
    const clusterId = parseHexId(clusterKey);
    if (clusterId === undefined) {
      continue;
    }
    ids.push(clusterId);
    const attrs = (cluster?.a ?? [])
      .map((a) => parseHexId(a))
      .filter((a): a is number => a !== undefined);
    if (attrs.length > 0) {
      attributes[clusterId] = attrs;
    }
  }
  return { ids, attributes };
}

/** Parses the compressed cloud node config (`endpoints:{"0x1":{dt,c:{s,c}}}`). */
export function parseEndpointsFromNodeConfig(
  payload: ESPRMNeoMatterNodeConfigPayload
): ESPRMNeoMatterEndpoint[] {
  const endpoints: ESPRMNeoMatterEndpoint[] = [];
  for (const [endpointKey, endpoint] of Object.entries(
    payload.endpoints ?? {}
  )) {
    const endpointId = parseHexId(endpointKey);
    if (endpointId === undefined) {
      continue;
    }
    const servers = parseClusterMap(endpoint?.c?.s);
    const clients = parseClusterMap(endpoint?.c?.c);
    endpoints.push({
      endpointId,
      deviceType: parseHexId(endpoint?.dt),
      serverClusters: servers.ids,
      clientClusters: clients.ids,
      serverClusterAttributes:
        Object.keys(servers.attributes).length > 0
          ? servers.attributes
          : undefined,
    });
  }
  return endpoints.sort((a, b) => a.endpointId - b.endpointId);
}

function parseClusterCollection(raw: unknown): {
  ids: number[];
  attributes: Record<number, number[]>;
} {
  if (Array.isArray(raw)) {
    return {
      ids: raw
        .map((id) => parseHexId(id))
        .filter((id): id is number => id !== undefined),
      attributes: {},
    };
  }
  if (raw && typeof raw === "object") {
    const ids: number[] = [];
    const attributes: Record<number, number[]> = {};
    for (const [clusterKey, entry] of Object.entries(
      raw as Record<string, unknown>
    )) {
      const clusterId = parseHexId(clusterKey);
      if (clusterId === undefined) {
        continue;
      }
      ids.push(clusterId);
      const attrList = (entry as { attributes?: unknown } | undefined)
        ?.attributes;
      if (Array.isArray(attrList)) {
        const attrs = attrList
          .map((a) => parseHexId(a))
          .filter((a): a is number => a !== undefined);
        if (attrs.length > 0) {
          attributes[clusterId] = attrs;
        }
      }
    }
    return { ids, attributes };
  }
  return { ids: [], attributes: {} };
}

/**
 * Parses the verbose commissioning metadata (`metadata.Matter.endpoints`).
 * Tolerates cluster collections as id arrays (Android confirm payload) and as
 * keyed maps with attribute lists (iOS / stored fixtures).
 */
export function parseEndpointsFromMatterMetadata(
  matterMeta: Record<string, unknown>
): ESPRMNeoMatterEndpoint[] {
  const rawEndpoints = matterMeta?.[NodeConfigKeys.ENDPOINTS];
  if (!rawEndpoints || typeof rawEndpoints !== "object") {
    return [];
  }
  const endpoints: ESPRMNeoMatterEndpoint[] = [];
  for (const [endpointKey, rawEndpoint] of Object.entries(
    rawEndpoints as Record<string, unknown>
  )) {
    const endpointId = parseHexId(endpointKey);
    if (
      endpointId === undefined ||
      !rawEndpoint ||
      typeof rawEndpoint !== "object"
    ) {
      continue;
    }
    const endpointRecord = rawEndpoint as Record<string, unknown>;
    const clusters =
      (endpointRecord[NodeConfigKeys.CLUSTERS] as
        | Record<string, unknown>
        | undefined) ?? endpointRecord;
    const servers = parseClusterCollection(clusters?.[NodeConfigKeys.SERVERS]);
    const clients = parseClusterCollection(clusters?.[NodeConfigKeys.CLIENTS]);
    endpoints.push({
      endpointId,
      deviceType: parseHexId(endpointRecord.deviceType ?? endpointRecord.dt),
      serverClusters: servers.ids,
      clientClusters: clients.ids,
      serverClusterAttributes:
        Object.keys(servers.attributes).length > 0
          ? servers.attributes
          : undefined,
    });
  }
  return endpoints.sort((a, b) => a.endpointId - b.endpointId);
}

interface CompiledParams {
  params: ESPRMNeoParamAPI[];
  addresses: ESPRMNeoMatterParamAddress[];
}

/** Param `type` token for a Matter cluster (classic parity: `server:0x6`). */
function clusterParamType(side: MatterClusterSide, clusterId: number): string {
  return `${side}:${formatHexId(clusterId)}`;
}

function rawClusterParam(
  deviceId: string,
  endpointId: number,
  clusterId: number,
  side: MatterClusterSide
): { param: ESPRMNeoParamAPI; address: ESPRMNeoMatterParamAddress } {
  const id = clusterParamType(side, clusterId);
  return {
    // No ui_type: raw cluster params resolve to no UI control and stay hidden.
    param: {
      id,
      type: id,
      data_type: RAW_PARAM_DATA_TYPE,
      properties: [MatterParamProperty.READ],
    } as ESPRMNeoParamAPI,
    address: {
      deviceId,
      paramId: id,
      endpointId,
      clusterId,
      clusterType: side,
    },
  };
}

function rawModesFromOptions(
  options?: ClusterParamOption[]
): Record<string, number> | undefined {
  if (!options || options.length === 0) {
    return undefined;
  }
  return Object.fromEntries(options.map((o) => [o.value, o.rawMode]));
}

function compileClusterParams(
  deviceId: string,
  endpointId: number,
  clusterIds: number[],
  side: MatterClusterSide,
  attributesByCluster?: Record<number, number[]>
): CompiledParams {
  const params: ESPRMNeoParamAPI[] = [];
  const addresses: ESPRMNeoMatterParamAddress[] = [];

  for (const clusterId of clusterIds) {
    const entry =
      side === MatterClusterSide.SERVER
        ? getClusterRegistryEntry(clusterId)
        : undefined;

    if (!entry) {
      const raw = rawClusterParam(deviceId, endpointId, clusterId, side);
      params.push(raw.param);
      addresses.push(raw.address);
      continue;
    }

    // Params whose `valueAttribute` the device does not advertise are dropped
    // at compile time (mirrors the classic app's UI-level
    // `filterUnsupportedMatterColorParams`); with no attribute list we fail
    // open, same as classic.
    const advertisedAttributes = MATTER_ATTRIBUTE_GATED_CLUSTER_IDS.includes(
      clusterId
    )
      ? attributesByCluster?.[clusterId]
      : undefined;
    // XY-only color light: the (CurrentX, CurrentY) pair is advertised but
    // neither HS attribute is, so `xyColorComponent` params compile XY-backed
    // instead of being dropped. Mixed HS+XY firmwares keep the HS backing.
    const xyColorFallback =
      advertisedAttributes !== undefined &&
      advertisedAttributes.includes(MatterXyColorControl.CURRENT_X_ATTRIBUTE) &&
      advertisedAttributes.includes(MatterXyColorControl.CURRENT_Y_ATTRIBUTE) &&
      !advertisedAttributes.includes(
        MatterXyColorControl.CURRENT_HUE_ATTRIBUTE
      ) &&
      !advertisedAttributes.includes(
        MatterXyColorControl.CURRENT_SATURATION_ATTRIBUTE
      );
    const paramDefs =
      advertisedAttributes && advertisedAttributes.length > 0
        ? entry.params.filter(
            (def) =>
              advertisedAttributes.includes(def.valueAttribute) ||
              (xyColorFallback && def.xyColorComponent !== undefined)
          )
        : entry.params;

    for (const def of paramDefs) {
      const writesAsCommand =
        def.writeAsCommand === true || def.matterCommandId !== undefined;
      const xyBacked = xyColorFallback && def.xyColorComponent !== undefined;
      params.push({
        id: def.name,
        type: clusterParamType(side, clusterId),
        data_type: def.dataType,
        properties: def.properties ?? [
          MatterParamProperty.READ,
          MatterParamProperty.WRITE,
        ],
        ui_type: def.uiType,
        bounds: def.meta,
        valid_strings: entry.defaultOptions?.map((o) => o.value),
      } as ESPRMNeoParamAPI);
      addresses.push(
        xyBacked
          ? {
              deviceId,
              paramId: def.name,
              endpointId,
              clusterId,
              clusterType: MatterClusterSide.SERVER,
              dataType: def.dataType,
              xyColorComponent: def.xyColorComponent,
            }
          : {
              deviceId,
              paramId: def.name,
              endpointId,
              clusterId,
              clusterType: MatterClusterSide.SERVER,
              // Classic-SDK parity: command-written params carry no attributeId
              // so shadow routing falls back to the registry's valueAttribute.
              attributeId: writesAsCommand ? undefined : def.valueAttribute,
              valueAttribute: def.valueAttribute,
              writeAsCommand: def.writeAsCommand,
              commandId: def.matterCommandId,
              dataType: def.dataType,
              rawModes: rawModesFromOptions(entry.defaultOptions),
              resolver: def.resolver,
            }
      );
    }
  }

  return { params, addresses };
}

/**
 * Compiles parsed endpoints into a base-SDK wire config plus the Matter
 * addressing index. Devices come from non-zero endpoints (registry-driven
 * params, raw hidden params for unregistered clusters; param-less endpoints
 * dropped); endpoint 0 becomes the hidden Matter Metadata service.
 */
export function compileMatterNodeModel(
  endpoints: ESPRMNeoMatterEndpoint[],
  ctx: ESPRMNeoMatterNodeContext
): ESPRMNeoMatterNodeModel {
  const paramIndex: Record<string, ESPRMNeoMatterParamAddress> = {};
  const services: ESPRMNeoServiceAPI[] = [];

  const devices = failSafeBuildAll(
    MatterTransformErrorCodes.DEVICE_TRANSFORM_FAILURE,
    endpoints,
    (endpoint): ESPRMNeoDeviceAPI | undefined => {
      if (endpoint.endpointId === 0) {
        return undefined;
      }
      const deviceId = formatHexId(endpoint.endpointId);
      const servers = compileClusterParams(
        deviceId,
        endpoint.endpointId,
        endpoint.serverClusters,
        MatterClusterSide.SERVER,
        endpoint.serverClusterAttributes
      );
      const clients = compileClusterParams(
        deviceId,
        endpoint.endpointId,
        endpoint.clientClusters,
        MatterClusterSide.CLIENT
      );
      const params = [...servers.params, ...clients.params];
      if (params.length === 0) {
        return undefined;
      }
      for (const address of [...servers.addresses, ...clients.addresses]) {
        paramIndex[`${address.deviceId}::${address.paramId}`] = address;
      }
      const onOffType = clusterParamType(
        MatterClusterSide.SERVER,
        ON_OFF_CLUSTER_ID
      );
      const primary =
        params.find((p) => p.type === onOffType)?.id ?? params[0].id;
      return {
        id: deviceId,
        type: `matter:${endpoint.deviceType ?? deviceId}`,
        primary,
        params,
      };
    },
    (endpoint) => ({ endpointId: endpoint.endpointId })
  );

  const rootEndpoint = endpoints.find((e) => e.endpointId === 0);
  if (rootEndpoint) {
    services.push({
      id: MatterMetadataServiceName,
      type: MatterMetadataServiceType,
      params: rootEndpoint.serverClusters.map((clusterId) => ({
        id: `${MatterClusterSide.SERVER}:${formatHexId(clusterId)}`,
        data_type: RAW_PARAM_DATA_TYPE,
        properties: [MatterParamProperty.READ],
      })) as ESPRMNeoParamAPI[],
    });
  }

  const nodeConfig: NodeConfigAPI = {
    node_id: ctx.nodeId,
    group_id: ctx.groupId,
    config_version: PureMatterFallbackConfig.CONFIG_VERSION,
    data_model: MATTER_NODE_CONFIG_DATA_MODEL,
    info: {
      name: ctx.deviceName ?? ctx.nodeId,
      type: PureMatterFallbackConfig.TYPE,
      model: ctx.model ?? PureMatterFallbackConfig.MODEL,
      fw_version: ctx.fwVersion ?? PureMatterFallbackConfig.FIRMWARE_VERSION,
    },
    devices,
    services,
  };

  return { nodeConfig, paramIndex, endpoints };
}
