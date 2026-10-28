/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Raising engine: a discovered Matter endpoint tree -> a derived RainMaker Neo
 * node config (`data_model: "default"`, `origin.type: "derived"`), driven entirely
 * by the mapping's runtime JSON. Two-level matching (spec §4.3): a Matter device
 * type on the endpoint selects a device-type rule (ideal); otherwise capabilities
 * still match cluster by cluster on a generic device (partial beats blank).
 *
 * Deterministic and stable across rediscovery (spec §3.6): endpoints ascending,
 * params in mapping order, device id = `<defaults.id>-EP<n>`, param id =
 * the capability's `defaults.id`. Two reporters raising the same node with the
 * same mapping version produce identical configs — the C engine (controller
 * firmware) and the Go engine (cloud) pin the same fixtures.
 *
 * Besides the config, the engine returns the binding table (param <-> endpoint
 * / cluster / attribute / transform) a controller needs to translate values and
 * issue commands at run time, and — mapping 1.1 — the event bindings tying a
 * device's derived events (a Generic Switch's presses) to their Matter event
 * paths.
 */

import {
  capabilityKey,
  findCapabilityByKey,
  findDeviceType,
  findEventCapability,
  getBundledRuntimeMapping,
  matchDeviceRule,
  isRecord,
} from "./runtime";
import {
  isFloatTransform,
  isScalarTransform,
  isStringModeTransform,
  toRmneo,
} from "./transforms";
import { MatterDescriptorRead } from "../utils/constants";
import { parseHexId, toIdList } from "../utils/helpers/hexId";
import type {
  MappingBounds,
  MappingCapability,
  MappingComposite,
  MappingDeviceRule,
  MappingDeviceType,
  RuntimeMapping,
  ValueLabel,
} from "./types";

// input -----------------------------------------------------------------------

/** One device-read mode choice (a SupportedModes struct: label + mode number). */
export interface ModeOption {
  label: string;
  value: number;
}

/** What is known about one server cluster on an endpoint. Everything optional. */
export interface RaisingCluster {
  /** AttributeList (0xFFFB), when read. */
  attributes?: number[];
  /** FeatureMap (0xFFFC), when read. Preferred over attributes for feature tests. */
  featureMap?: number;
  /** Attribute values by id, when read (e.g. ColorTempPhysicalMin/MaxMireds for bounds). */
  values?: Record<number, unknown>;
  /** Device-read mode lists by attribute (SupportedModes) — device_enum params need them. */
  options?: Record<number, ModeOption[]>;
}

export interface RaisingEndpoint {
  endpointId: number;
  /** DeviceTypeList ids (primary first). Empty for the root or when unread. */
  deviceTypes: number[];
  servers: Record<number, RaisingCluster>;
}

export interface RaisingNodeInfo {
  name?: string;
  type?: string;
  fwVersion?: string;
  model?: string;
}

export interface RaisingInput {
  endpoints: RaisingEndpoint[];
  info?: RaisingNodeInfo;
}

// output ----------------------------------------------------------------------

export type RaisingMatchLevel = "device_type" | "cluster";

export interface DerivedParam {
  id: string;
  type: string;
  data_type: string;
  properties: string[];
  ui_type?: string;
  bounds?: MappingBounds;
  valid_strs?: string[];
  /** Canonical unit token for the value (`celsius`, `lux`, ...); no symbols. */
  unit?: string;
  /**
   * Labels for this param's enumerable values. The `value` is the param's own
   * value; the Matter numbering behind it lives on the binding, not here.
   */
  valid_values?: ValueLabel[];
}

/** A transient occurrence the device can emit (no persistent value). */
export interface DerivedEvent {
  id: string;
  type: string;
  severity?: string;
}

export interface DerivedDevice {
  id: string;
  type: string;
  primary?: string;
  params: DerivedParam[];
  events?: DerivedEvent[];
}

export interface DerivedOrigin {
  type: "derived";
  source: "matter";
  mapping_version: string;
}

export interface DerivedNodeInfo {
  name?: string;
  /** Node type the apps already key off for Matter-commissioned nodes (`pure_matter`). */
  type?: string;
  fw_version?: string;
  model?: string;
}

/** The node config shape RainMaker Neo firmware reports, with derived provenance. */
export interface DerivedNodeConfig {
  /** The RainMaker Neo data model, as native firmware reports it. */
  data_model: "default";
  origin: DerivedOrigin;
  info: DerivedNodeInfo;
  devices: DerivedDevice[];
  services: never[];
}

/** One derived param's tie to the Matter tree, for run-time value translation. */
export interface RaisingBinding {
  endpointId: number;
  deviceId: string;
  paramId: string;
  paramType: string;
  cluster: number;
  /** One attribute for a scalar capability; the composite's list otherwise. */
  attributes: number[];
  matchLevel: RaisingMatchLevel;
  /** Set for scalar bindings (transform, write_as, null_value, ...). */
  capability?: MappingCapability;
  /** Set when the param is reached through a composite (e.g. hue via XY). */
  composite?: MappingComposite;
  /** The device-read mode map for device_enum params (label <-> mode number). */
  options?: ModeOption[];
  /** The Matter device type that selected the rule, for device_type matches. */
  matterDeviceType?: number;
}

/** One derived event's tie to its Matter event path (a Generic Switch press). */
export interface RaisingEventBinding {
  endpointId: number;
  deviceId: string;
  eventId: string;
  eventType: string;
  severity?: string;
  cluster: number;
  matterEvent: number;
}

export interface RaisingUnmapped {
  endpointId: number;
  /** Server clusters no binding references (candidates for future vocabulary). */
  clusters: number[];
}

export interface RaisingResult {
  config: DerivedNodeConfig;
  bindings: RaisingBinding[];
  events: RaisingEventBinding[];
  unmapped: RaisingUnmapped[];
}

export interface RaisingOptions {
  /** RainMaker device type for cluster-level matches. */
  genericDeviceType?: string;
  /** Device id stem for cluster-level matches (suffixed `-EP<n>`). */
  genericDeviceId?: string;
  /**
   * Whether `esp.param.identify` is raised when the Identify cluster exists.
   * Off by default: vocabulary is curated, not imported (spec §5.4).
   */
  includeIdentify?: boolean;
}

export const GENERIC_DEVICE_TYPE = "esp.device.other";
const GENERIC_DEVICE_ID = "Device";
const ROOT_ENDPOINT_ID = MatterDescriptorRead.ROOT_ENDPOINT_ID;
const IDENTIFY_PARAM_TYPE = "esp.param.identify";

// feature evidence --------------------------------------------------------------

/**
 * Whether a cluster on an endpoint supports what a mapping entry needs. With a
 * FeatureMap the entry's required bits (`matter_match.feature_map`, mapping 1.1)
 * decide; otherwise the AttributeList must contain the mapped attribute(s); with
 * neither, a feature-less entry is assumed present (the cluster's mandatory
 * attributes) and a feature-gated one is not — a derived hue slider that drives
 * nothing is worse than no slider.
 */
export function clusterSupports(
  cluster: RaisingCluster,
  requiredFeatures: number,
  attributes: readonly number[]
): boolean {
  if (requiredFeatures !== 0 && cluster.featureMap !== undefined) {
    return (cluster.featureMap & requiredFeatures) === requiredFeatures;
  }
  if (cluster.attributes !== undefined) {
    return attributes.every((a) => cluster.attributes!.includes(a));
  }
  return requiredFeatures === 0;
}

// matching --------------------------------------------------------------------

export interface DeviceTypeMatch {
  deviceType: MappingDeviceType;
  rule: MappingDeviceRule;
  matterDeviceType: number;
}

/**
 * The first mapping rule (device types in mapping order, rules most specific
 * first) whose Matter device type the endpoint advertises.
 */
function matchEndpointDeviceType(
  mapping: RuntimeMapping,
  endpoint: RaisingEndpoint
): DeviceTypeMatch | undefined {
  for (const deviceType of mapping.device_types) {
    for (const rule of deviceType.rules) {
      if (endpoint.deviceTypes.includes(rule.matter_device_type)) {
        return { deviceType, rule, matterDeviceType: rule.matter_device_type };
      }
    }
  }
  return undefined;
}

// synthesis -------------------------------------------------------------------

function lastSegment(type: string): string {
  const seg = type.split(".").pop() ?? type;
  return seg.charAt(0).toUpperCase() + seg.slice(1);
}

function dataTypeFor(cap: MappingCapability): string {
  if (cap.defaults?.data_type) return cap.defaults.data_type;
  if (cap.transform.type === "string" || isStringModeTransform(cap.transform)) {
    return "string";
  }
  if (isFloatTransform(cap.transform)) return "float";
  const vt = cap.matter_match.value_type;
  if (vt === "bool") return "bool";
  if (vt === "string") return "string";
  return "int";
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return undefined;
}

/**
 * Bounds for a derived param: read from the device through `bounds_from` when
 * both attribute values are known (e.g. ColorTempPhysicalMin/MaxMireds ->
 * kelvin), else the mapping's `defaults.bounds`. Bounds stay in the integer
 * domain (a 700 centi-degree limit reads as 7).
 */
function boundsFor(
  cap: MappingCapability,
  cluster: RaisingCluster | undefined
): MappingBounds | undefined {
  const fallback = cap.defaults?.bounds;
  const bf = cap.bounds_from;
  if (bf && cluster?.values && isScalarTransform(cap.transform)) {
    const lo = asNumber(cluster.values[bf.min]);
    const hi = asNumber(cluster.values[bf.max]);
    if (lo !== undefined && hi !== undefined && lo > 0 && hi > 0) {
      const a = toRmneo(cap.transform, lo);
      const b = toRmneo(cap.transform, hi);
      return {
        min: Math.min(a, b),
        max: Math.max(a, b),
        step: fallback?.step ?? 1,
      };
    }
  }
  return fallback ? { ...fallback } : undefined;
}

/**
 * The device-read mode list a device_enum capability needs; undefined when the
 * discovery did not carry it (the param is then not raised: a mode dropdown
 * without labels drives nothing).
 */
function deviceOptions(
  cap: MappingCapability,
  cluster: RaisingCluster | undefined
): ModeOption[] | undefined {
  if (cap.transform.type !== "device_enum") return undefined;
  if (!cap.options_from || !cluster?.options) return undefined;
  const options = cluster.options[cap.options_from.attribute];
  return options && options.length > 0 ? options : undefined;
}

function paramFor(
  cap: MappingCapability,
  cluster: RaisingCluster | undefined,
  options?: ModeOption[]
): DerivedParam {
  const param: DerivedParam = {
    id: cap.defaults?.id ?? lastSegment(cap.capability),
    type: cap.capability,
    data_type: dataTypeFor(cap),
    properties: cap.defaults?.properties ?? ["read", "write"],
  };
  if (cap.defaults?.ui_type) param.ui_type = cap.defaults.ui_type;
  const bounds = boundsFor(cap, cluster);
  if (bounds) param.bounds = bounds;
  // valid_strs: the device-read mode labels for device_enum, else the mapping's list.
  if (options && options.length > 0) {
    param.valid_strs = options.map((o) => o.label);
  } else if (cap.defaults?.valid_strs) {
    param.valid_strs = [...cap.defaults.valid_strs];
  }
  if (cap.defaults?.unit) param.unit = cap.defaults.unit;
  // valid_values is mapping-declared vocabulary; the device-read mode list
  // above is instance data and never becomes one.
  if (cap.defaults?.valid_values) {
    param.valid_values = cap.defaults.valid_values.map((v) => ({ ...v }));
  }
  return param;
}

// engine ----------------------------------------------------------------------

/**
 * Raise a derived node config from a discovered endpoint tree. Pure: no I/O,
 * no clock; the same input and mapping always yield the same output.
 */
export function raiseNodeConfig(
  input: RaisingInput,
  mapping: RuntimeMapping = getBundledRuntimeMapping(),
  options: RaisingOptions = {}
): RaisingResult {
  const genericType = options.genericDeviceType ?? GENERIC_DEVICE_TYPE;
  const genericId = options.genericDeviceId ?? GENERIC_DEVICE_ID;
  const devices: DerivedDevice[] = [];
  const bindings: RaisingBinding[] = [];
  const eventBindings: RaisingEventBinding[] = [];
  const unmapped: RaisingUnmapped[] = [];

  const endpoints = [...input.endpoints]
    .filter((e) => e.endpointId !== ROOT_ENDPOINT_ID)
    .sort((a, b) => a.endpointId - b.endpointId);
  const root = input.endpoints.find((e) => e.endpointId === ROOT_ENDPOINT_ID);

  for (const endpoint of endpoints) {
    const match = matchEndpointDeviceType(mapping, endpoint);
    const level: RaisingMatchLevel = match ? "device_type" : "cluster";
    // Device-type match: the rule's params (required, then optional) lead, and
    // any other non-gated capability whose cluster the endpoint carries follows
    // (cross-cutting vocabulary such as Identify). Cluster floor: every
    // non-gated capability is a candidate; presence decides. References are
    // entry keys (mapping 1.1: `esp.param.power@fan`).
    const floor = mapping.capabilities
      .filter((c) => !c.rule_gated && !c.matter_match.node_scoped)
      .map((c) => capabilityKey(c));
    const ruleParams = match
      ? [...(match.rule.params ?? []), ...(match.rule.optional_params ?? [])]
      : [];
    const candidates = [
      ...ruleParams,
      ...floor.filter((c) => !ruleParams.includes(c)),
    ];
    const deviceType = match ? match.deviceType.device_type : genericType;
    const idStem = match
      ? (match.deviceType.defaults?.id ??
        lastSegment(match.deviceType.device_type))
      : genericId;
    const deviceId = `${idStem}-EP${endpoint.endpointId}`;
    const params: DerivedParam[] = [];
    const deviceBindings: RaisingBinding[] = [];
    const deviceEvents: DerivedEvent[] = [];
    const deviceEventBindings: RaisingEventBinding[] = [];
    const seen = new Set<string>(); // by capability type: one param id per device

    const add = (param: DerivedParam, binding: RaisingBinding) => {
      if (seen.has(param.type)) return;
      seen.add(param.type);
      params.push(param);
      deviceBindings.push(binding);
    };

    for (const ref of candidates) {
      const cap = findCapabilityByKey(mapping, ref);
      if (!cap || cap.matter_match.node_scoped || seen.has(cap.capability)) {
        continue;
      }
      if (cap.capability === IDENTIFY_PARAM_TYPE && !options.includeIdentify) {
        continue;
      }
      const cluster = endpoint.servers[cap.matter_match.cluster];
      if (!cluster) continue;
      if (
        !clusterSupports(cluster, cap.matter_match.feature_map ?? 0, [
          cap.matter_match.attribute,
        ])
      ) {
        continue;
      }
      const modeOptions = deviceOptions(cap, cluster);
      if (cap.transform.type === "device_enum" && !modeOptions) continue;
      add(paramFor(cap, cluster, modeOptions), {
        endpointId: endpoint.endpointId,
        deviceId,
        paramId: cap.defaults?.id ?? lastSegment(cap.capability),
        paramType: cap.capability,
        cluster: cap.matter_match.cluster,
        attributes: [cap.matter_match.attribute],
        matchLevel: level,
        capability: cap,
        ...(modeOptions ? { options: modeOptions } : {}),
        matterDeviceType: match?.matterDeviceType,
      });
    }

    // Composites reach params the scalar path could not: an XY-only color light
    // still yields hue/saturation through the hsv_xy conversion.
    for (const composite of mapping.composites) {
      const cluster = endpoint.servers[composite.matter_match.cluster];
      if (!cluster) continue;
      if (
        !clusterSupports(
          cluster,
          composite.matter_match.feature_map ?? 0,
          composite.matter_match.attributes
        )
      ) {
        continue;
      }
      for (const ref of composite.params) {
        const cap = findCapabilityByKey(mapping, ref);
        if (!cap || seen.has(cap.capability)) continue;
        add(paramFor(cap, undefined), {
          endpointId: endpoint.endpointId,
          deviceId,
          paramId: cap.defaults?.id ?? lastSegment(cap.capability),
          paramType: cap.capability,
          cluster: composite.matter_match.cluster,
          attributes: [...composite.matter_match.attributes],
          matchLevel: level,
          composite,
          matterDeviceType: match?.matterDeviceType,
        });
      }
    }

    // Events the matched rule names (a Generic Switch's presses): representation
    // plus a binding tying the derived event to its Matter event path.
    if (match) {
      for (const ref of match.rule.events ?? []) {
        const event = findEventCapability(mapping, ref);
        if (!event) continue;
        const cluster = endpoint.servers[event.matter_match.cluster];
        if (!cluster) continue;
        if (
          !clusterSupports(cluster, event.matter_match.feature_map ?? 0, [])
        ) {
          continue;
        }
        const eventId = event.defaults?.id ?? lastSegment(event.event);
        const derived: DerivedEvent = { id: eventId, type: event.event };
        if (event.defaults?.severity) {
          derived.severity = event.defaults.severity;
        }
        deviceEvents.push(derived);
        deviceEventBindings.push({
          endpointId: endpoint.endpointId,
          deviceId,
          eventId,
          eventType: event.event,
          ...(event.defaults?.severity
            ? { severity: event.defaults.severity }
            : {}),
          cluster: event.matter_match.cluster,
          matterEvent: event.matter_match.event,
        });
      }
    }

    const bound = new Set([
      ...deviceBindings.map((b) => b.cluster),
      ...deviceEventBindings.map((b) => b.cluster),
    ]);
    const leftover = Object.keys(endpoint.servers)
      .map(Number)
      .filter((c) => !bound.has(c))
      .sort((a, b) => a - b);
    if (leftover.length > 0) {
      unmapped.push({ endpointId: endpoint.endpointId, clusters: leftover });
    }
    if (params.length === 0 && deviceEvents.length === 0) continue;

    const device: DerivedDevice = { id: deviceId, type: deviceType, params };
    const primaryType = match?.deviceType.defaults?.primary;
    const primary = primaryType
      ? params.find((p) => p.type === primaryType)
      : undefined;
    if (primary) device.primary = primary.id;
    if (deviceEvents.length > 0) device.events = deviceEvents;
    devices.push(device);
    bindings.push(...deviceBindings);
    eventBindings.push(...deviceEventBindings);
  }

  // Node-scoped capabilities (e.g. the name on BasicInformation.NodeLabel) belong
  // to the device only when the node has exactly one — spec §4.4.
  if (root && devices.length === 1) {
    const device = devices[0];
    for (const cap of mapping.capabilities) {
      if (!cap.matter_match.node_scoped) continue;
      const cluster = root.servers[cap.matter_match.cluster];
      if (!cluster) continue;
      if (
        !clusterSupports(cluster, cap.matter_match.feature_map ?? 0, [
          cap.matter_match.attribute,
        ])
      ) {
        continue;
      }
      if (device.params.some((p) => p.type === cap.capability)) continue;
      device.params.push(paramFor(cap, cluster));
      bindings.push({
        endpointId: ROOT_ENDPOINT_ID,
        deviceId: device.id,
        paramId: cap.defaults?.id ?? lastSegment(cap.capability),
        paramType: cap.capability,
        cluster: cap.matter_match.cluster,
        attributes: [cap.matter_match.attribute],
        matchLevel: "device_type",
        capability: cap,
      });
    }
  }

  const info: DerivedNodeInfo = {};
  if (input.info?.name) info.name = input.info.name;
  if (input.info?.type) info.type = input.info.type;
  if (input.info?.fwVersion) info.fw_version = input.info.fwVersion;
  if (input.info?.model) info.model = input.info.model;

  return {
    config: {
      data_model: "default",
      origin: {
        type: "derived",
        source: "matter",
        mapping_version: mapping.mapping_version,
      },
      info,
      devices,
      services: [],
    },
    bindings,
    events: eventBindings,
    unmapped,
  };
}

// input adapters ----------------------------------------------------------------

function toModeOptions(raw: unknown): ModeOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const options: ModeOption[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const label = entry.label;
    const value = entry.value;
    if (
      typeof label === "string" &&
      label &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      options.push({ label, value });
    }
  }
  return options.length > 0 ? options : undefined;
}

/** Server clusters as an id array (Android confirm payload) or an id-keyed map. */
function normalizeServers(raw: unknown): Record<number, RaisingCluster> {
  const out: Record<number, RaisingCluster> = {};
  if (Array.isArray(raw)) {
    for (const id of raw) {
      const n = parseHexId(id);
      if (n !== undefined) out[n] = {};
    }
    return out;
  }
  if (!isRecord(raw)) return out;
  for (const [key, entry] of Object.entries(raw)) {
    const id = parseHexId(key);
    if (id === undefined) continue;
    const cluster: RaisingCluster = {};
    if (isRecord(entry)) {
      const attributes = toIdList(entry.attributes ?? entry.a);
      if (attributes) cluster.attributes = attributes;
      const fm = parseHexId(entry.featureMap ?? entry.fm);
      if (fm !== undefined) cluster.featureMap = fm;
      if (isRecord(entry.values)) {
        const values: Record<number, unknown> = {};
        for (const [k, v] of Object.entries(entry.values)) {
          const attr = parseHexId(k);
          if (attr !== undefined) values[attr] = v;
        }
        cluster.values = values;
      }
      if (isRecord(entry.options)) {
        const options: Record<number, ModeOption[]> = {};
        for (const [k, v] of Object.entries(entry.options)) {
          const attr = parseHexId(k);
          const modes = attr !== undefined ? toModeOptions(v) : undefined;
          if (attr !== undefined && modes) options[attr] = modes;
        }
        if (Object.keys(options).length > 0) cluster.options = options;
      }
    }
    out[id] = cluster;
  }
  return out;
}

/**
 * Build the engine input from any of the endpoint-tree shapes the SDK handles:
 * the native commissioning metadata / topology walk (`endpoints[hex] =
 * {deviceType, clusters: {servers}}`, servers as an id array or an id-keyed
 * map with `attributes`) and the compressed cloud payload (`{dt, c: {s: {id:
 * {a}}}}`). Optional `featureMap`/`fm`, `values` and `options` (device-read
 * mode lists) per cluster are carried through when a caller has read them.
 */
export function raisingInputFromEndpointTree(
  tree: Record<string, unknown>
): RaisingInput {
  const endpoints: RaisingEndpoint[] = [];
  const rawEndpoints = tree.endpoints;
  if (isRecord(rawEndpoints)) {
    for (const [key, raw] of Object.entries(rawEndpoints)) {
      const endpointId = parseHexId(key);
      if (endpointId === undefined || !isRecord(raw)) continue;
      const dtRaw = raw.deviceType ?? raw.dt ?? raw.deviceTypes;
      const deviceTypes = Array.isArray(dtRaw)
        ? (toIdList(dtRaw) ?? [])
        : ((): number[] => {
            const one = parseHexId(dtRaw);
            return one === undefined ? [] : [one];
          })();
      const clusters = isRecord(raw.clusters)
        ? raw.clusters
        : isRecord(raw.c)
          ? raw.c
          : raw;
      const servers = normalizeServers(clusters.servers ?? clusters.s);
      endpoints.push({ endpointId, deviceTypes, servers });
    }
  }
  const info: RaisingNodeInfo = {};
  const infoBlock = isRecord(tree.info) ? tree.info : {};
  const name = tree.deviceName ?? infoBlock.name;
  const fw =
    tree.softwareVersionString ?? tree.softwareVersion ?? infoBlock.fw_version;
  const model = tree.productName ?? infoBlock.model;
  if (typeof name === "string" && name) info.name = name;
  if (typeof fw === "string" && fw) info.fwVersion = fw;
  if (typeof model === "string" && model) info.model = model;
  return Object.keys(info).length > 0 ? { endpoints, info } : { endpoints };
}

// bindings from a stored derived config -------------------------------------------

/** Endpoint number encoded in a derived device id (`Light-EP1` -> 1). */
export function endpointFromDeviceId(deviceId: string): number | undefined {
  const m = /-EP(\d+)$/.exec(deviceId);
  return m ? Number(m[1]) : undefined;
}

/**
 * Recover the binding table for a derived config read back from the cloud.
 *
 * Bindings are reconstructed from the config and the mapping: endpoint from the
 * device id, cluster / attribute / transform from the param's capability. An
 * endpoint tree (commissioning metadata or a Descriptor walk), when supplied,
 * *refines* them — a feature-gated color param whose HS attributes the device
 * does not carry moves to the XY composite, the Matter device type comes from
 * the tree, and device-read mode options attach to device_enum params.
 * Refinement never drops a binding: a param the tree cannot confirm keeps its
 * config-derived binding, so a partial walk (say, an unreadable
 * DeviceTypeList) can only improve the table. Without a tree the color params
 * stay on the scalar HS path until a topology walk says otherwise. Params the
 * mapping does not know are skipped and reported.
 */
export function bindingsFromDerivedConfig(
  config: Pick<DerivedNodeConfig, "devices">,
  mapping: RuntimeMapping = getBundledRuntimeMapping(),
  options: { tree?: RaisingInput } = {}
): {
  bindings: RaisingBinding[];
  unknownParams: { deviceId: string; paramId: string }[];
} {
  const unknownParams: { deviceId: string; paramId: string }[] = [];
  const bindings: RaisingBinding[] = [];
  const singleDevice = config.devices.length === 1;
  const treeEndpoint = (id: number) =>
    options.tree?.endpoints.find((e) => e.endpointId === id);

  const compositeFor = (type: string): MappingComposite | undefined =>
    mapping.composites.find((c) =>
      c.params.some((ref) => ref.split("@")[0] === type)
    );

  // Param types repeat across families (`esp.param.power` on OnOff and on
  // FanControl); pick the entry the device's family actually uses — the one
  // whose cluster the tree's endpoint carries, else the id-less base entry.
  const capabilityForParam = (
    type: string,
    endpoint: RaisingEndpoint | undefined
  ): MappingCapability | undefined => {
    const entries = mapping.capabilities.filter((c) => c.capability === type);
    if (entries.length === 0) return undefined;
    if (endpoint) {
      const carried = entries.find(
        (c) => endpoint.servers[c.matter_match.cluster]
      );
      if (carried) return carried;
    }
    return entries.find((c) => !c.id) ?? entries[0];
  };

  for (const device of config.devices) {
    const endpointId = endpointFromDeviceId(device.id);
    const endpoint =
      endpointId === undefined ? undefined : treeEndpoint(endpointId);
    // The Matter device type: the tree's if it has one, else the type the
    // device's params select the same way lowering does.
    const deviceType = findDeviceType(mapping, device.type);
    const matterDeviceType =
      endpoint?.deviceTypes[0] ??
      (deviceType
        ? matchDeviceRule(
            deviceType,
            device.params.map((p) => p.type)
          )?.matter_device_type
        : undefined);

    for (const param of device.params) {
      const cap = capabilityForParam(param.type, endpoint);
      if (!cap) {
        unknownParams.push({ deviceId: device.id, paramId: param.id });
        continue;
      }
      const base = {
        deviceId: device.id,
        paramId: param.id,
        paramType: param.type,
        matchLevel: "device_type" as const,
      };
      if (cap.matter_match.node_scoped) {
        if (!singleDevice) {
          unknownParams.push({ deviceId: device.id, paramId: param.id });
          continue;
        }
        bindings.push({
          ...base,
          endpointId: ROOT_ENDPOINT_ID,
          cluster: cap.matter_match.cluster,
          attributes: [cap.matter_match.attribute],
          capability: cap,
        });
        continue;
      }
      if (endpointId === undefined) {
        unknownParams.push({ deviceId: device.id, paramId: param.id });
        continue;
      }
      const composite = compositeFor(param.type);
      // Decide scalar vs composite: the tree's evidence when it has the
      // cluster, else scalar.
      let useComposite = false;
      const cluster = endpoint?.servers[cap.matter_match.cluster];
      if (composite && cluster) {
        const scalarOk = clusterSupports(
          cluster,
          cap.matter_match.feature_map ?? 0,
          [cap.matter_match.attribute]
        );
        const compositeOk = clusterSupports(
          cluster,
          composite.matter_match.feature_map ?? 0,
          composite.matter_match.attributes
        );
        useComposite = !scalarOk && compositeOk;
      }
      const modeOptions = deviceOptions(cap, cluster);
      bindings.push({
        ...base,
        endpointId,
        cluster: useComposite
          ? composite!.matter_match.cluster
          : cap.matter_match.cluster,
        attributes: useComposite
          ? [...composite!.matter_match.attributes]
          : [cap.matter_match.attribute],
        ...(useComposite ? { composite: composite! } : { capability: cap }),
        ...(modeOptions ? { options: modeOptions } : {}),
        ...(matterDeviceType !== undefined ? { matterDeviceType } : {}),
      });
    }
  }
  return { bindings, unknownParams };
}
