/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Node model for a pure Matter node whose stored config is a *derived*
 * RainMaker Neo config (raised through the mapping at commissioning). The
 * devices and params are the config's own — the same wire shape native
 * firmware reports — and each param is tied to its Matter attribute(s) by a
 * binding recovered from the mapping, so control and state ride the fabric
 * locally while the app sees an ordinary RainMaker light.
 */

import type { NodeConfigAPI } from "@espressif/rainmaker-neo-base-sdk";
import {
  bindingsFromDerivedConfig,
  type DerivedNodeConfig,
  type RaisingBinding,
  type RaisingInput,
} from "../../mapping/raise";
import type {
  ESPRMNeoMatterEndpoint,
  ESPRMNeoMatterNodeContext,
  ESPRMNeoMatterNodeModel,
  ESPRMNeoMatterParamAddress,
} from "../../types/node";
import {
  MATTER_NODE_CONFIG_DATA_MODEL,
  MatterClusterSide,
  PureMatterFallbackConfig,
} from "../../utils/constants";

/** A stored config raised from a Matter node: RainMaker model, derived provenance. */
export function isDerivedNodeConfig(
  config: unknown
): config is DerivedNodeConfig {
  const c = config as Partial<DerivedNodeConfig> | null | undefined;
  return (
    !!c &&
    typeof c === "object" &&
    c.origin?.type === "derived" &&
    Array.isArray(c.devices) &&
    (c as { endpoints?: unknown }).endpoints == null
  );
}

export function attributeCacheKey(
  endpointId: number,
  clusterId: number,
  attributeId: number
): string {
  return `${endpointId}/${clusterId}/${attributeId}`;
}

/** Latest known values of a cluster's attributes, keyed by attribute id. */
export function cachedSiblings(
  cache: Record<string, unknown>,
  endpointId: number,
  clusterId: number
): Record<number, unknown> {
  const prefix = `${endpointId}/${clusterId}/`;
  const out: Record<number, unknown> = {};
  for (const [key, value] of Object.entries(cache)) {
    if (key.startsWith(prefix)) out[Number(key.slice(prefix.length))] = value;
  }
  return out;
}

function paramAddressFromBinding(
  binding: RaisingBinding,
  dataType?: string
): ESPRMNeoMatterParamAddress {
  const scalar = binding.capability !== undefined;
  return {
    deviceId: binding.deviceId,
    paramId: binding.paramId,
    endpointId: binding.endpointId,
    clusterId: binding.cluster,
    clusterType: MatterClusterSide.SERVER,
    // Subscription routing matches on `binding.attributes`; these two serve
    // the readers that address params by attribute — the subscription
    // channel's fallback match and the transport's per-param reads.
    attributeId: binding.attributes[0],
    valueAttribute: scalar ? binding.attributes[0] : undefined,
    writeAsCommand: Boolean(binding.capability?.write_as),
    dataType,
    binding,
  };
}

function endpointsFromBindings(
  bindings: RaisingBinding[]
): ESPRMNeoMatterEndpoint[] {
  // Device type and the bound attributes per cluster are kept: the app rebuilds
  // `metadata.Matter` from these endpoints on a rename and re-raises it, and
  // that re-raise must find the same evidence (CT/HS/XY) the config was built
  // from.
  type EndpointAcc = {
    clusters: Map<number, Set<number>>;
    deviceType?: number;
  };
  const byEndpoint = new Map<number, EndpointAcc>();
  for (const b of bindings) {
    const entry: EndpointAcc = byEndpoint.get(b.endpointId) ?? {
      clusters: new Map(),
    };
    const attrs = entry.clusters.get(b.cluster) ?? new Set<number>();
    for (const a of b.attributes) attrs.add(a);
    entry.clusters.set(b.cluster, attrs);
    entry.deviceType ??= b.matterDeviceType;
    byEndpoint.set(b.endpointId, entry);
  }
  return [...byEndpoint.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([endpointId, entry]) => {
      const serverClusters = [...entry.clusters.keys()].sort((a, b) => a - b);
      const serverClusterAttributes: Record<number, number[]> = {};
      for (const c of serverClusters) {
        serverClusterAttributes[c] = [...entry.clusters.get(c)!].sort(
          (a, b) => a - b
        );
      }
      return {
        endpointId,
        ...(entry.deviceType !== undefined
          ? { deviceType: entry.deviceType }
          : {}),
        serverClusters,
        clientClusters: [],
        serverClusterAttributes,
      };
    });
}

export interface DerivedNodeCompilation {
  model: ESPRMNeoMatterNodeModel;
  bindings: RaisingBinding[];
}

/**
 * Compile the node model for a derived config. With a fresh endpoint tree the
 * bindings are exact (HS vs XY color path); without one they are reconstructed
 * from the config and the mapping. The in-memory `nodeConfig.data_model` is set
 * to the Matter marker so the base SDK treats the node as shadowless (a pure
 * Matter node has no AWS IoT shadow); the stored config keeps `"default"` so
 * the cloud sees a native-shaped config — see ESPRMNeoMatterNode.derivedConfig.
 */
export function compileDerivedNodeModel(
  config: DerivedNodeConfig,
  ctx: ESPRMNeoMatterNodeContext,
  options: { tree?: RaisingInput } = {}
): DerivedNodeCompilation {
  const { bindings } = bindingsFromDerivedConfig(config, undefined, {
    tree: options.tree,
  });
  const dataTypes = new Map<string, string>();
  for (const d of config.devices)
    for (const p of d.params) dataTypes.set(`${d.id}::${p.id}`, p.data_type);
  const paramIndex: Record<string, ESPRMNeoMatterParamAddress> = {};
  for (const b of bindings) {
    const key = `${b.deviceId}::${b.paramId}`;
    paramIndex[key] = paramAddressFromBinding(b, dataTypes.get(key));
  }
  const nodeConfig = {
    ...config,
    node_id: ctx.nodeId,
    config_version: PureMatterFallbackConfig.CONFIG_VERSION,
    data_model: MATTER_NODE_CONFIG_DATA_MODEL,
    services: [],
  } as unknown as NodeConfigAPI;
  return {
    model: {
      nodeConfig,
      paramIndex,
      endpoints: endpointsFromBindings(bindings),
    },
    bindings,
  };
}
