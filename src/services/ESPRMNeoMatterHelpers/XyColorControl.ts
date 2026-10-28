/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * XY-compound color backing for hue/saturation params on XY-only lights.
 *
 * A hue or saturation VALUE is a function of the (CurrentX, CurrentY) pair —
 * decoding a single attribute report is meaningless on its own — and a WRITE
 * needs the sibling component's current value to build the (X, Y) pair
 * `MoveToColor` requires. Registry resolvers are stateless `(rawValue) →
 * value` hooks with no node/endpoint identity, so the cross-attribute state
 * lives here instead: one module-level cache keyed by `(matterNodeId,
 * endpointId)`, following the per-operational-id caches in
 * `MatterNodeRegistry` and cleared with them by `clearMatterNodeRegistry`.
 *
 * Consumed by the subscription channel (pairing inbound CurrentX/CurrentY
 * reports into hue/sat param updates), the `matter_local` transport (pair
 * reads on `getParams`, `MoveToColor` invokes on writes), and fed by both so
 * the cache is current wherever the last X/Y values came from.
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";
import type { ESPRMNeoMatterParamAddress } from "../../types/node";
import type { ESPRMNeoMatterControlAdapterInterface } from "../ESPRMNeoMatterTransport/ESPRMNeoMatterControlAdapterInterface";
import type { MatterDeviceUpdate } from "../../types/subscription";
import { MatterXyColorControl } from "../../utils/constants";
import {
  hueSaturationToMatterXy,
  matterXyToHueSaturation,
} from "../../utils/colorXy";
import {
  findLiveParam,
  setLiveParamValue,
} from "../../utils/helpers/liveParam";

const logger = new Logger("XyColorControl");

interface XyColorState {
  /** Last known CurrentX/CurrentY wire values (from reports, reads or writes). */
  rawX?: number;
  rawY?: number;
}

/** Keyed `<MATTERNODEID>::<endpointId>` (operational id uppercased). */
const xyStateByNodeEndpoint = new Map<string, XyColorState>();

function stateKey(matterNodeId: string, endpointId: number): string {
  return `${matterNodeId.toUpperCase()}::${endpointId}`;
}

function stateFor(matterNodeId: string, endpointId: number): XyColorState {
  const key = stateKey(matterNodeId, endpointId);
  let state = xyStateByNodeEndpoint.get(key);
  if (!state) {
    state = {};
    xyStateByNodeEndpoint.set(key, state);
  }
  return state;
}

/** Clears all cached XY color state (tests / logout). */
export function clearXyColorStateMemory(): void {
  xyStateByNodeEndpoint.clear();
}

/** The node's XY-backed param addresses on one endpoint (0, 1 or 2 entries). */
function xyColorAddressesFor(
  node: ESPRMNeoMatterNode,
  endpointId: number
): ESPRMNeoMatterParamAddress[] {
  return Object.values(node.matterParamIndex).filter(
    (address) =>
      address.xyColorComponent !== undefined &&
      address.endpointId === endpointId
  );
}

/** Writes a decoded component value onto the live param instance. */
function syncParamInstance(
  node: ESPRMNeoMatterNode,
  address: ESPRMNeoMatterParamAddress,
  value: string
): void {
  setLiveParamValue(node, address.deviceId, address.paramId, value);
}

/**
 * Projects a complete (X, Y) pair onto the endpoint's XY-backed params.
 * @returns Subscription-shaped payload (`{deviceId: {paramId: value}}`), or
 * an empty object while the pair is still incomplete.
 */
function projectXyState(
  node: ESPRMNeoMatterNode,
  addresses: ESPRMNeoMatterParamAddress[],
  state: XyColorState
): Record<string, Record<string, unknown>> {
  if (state.rawX === undefined || state.rawY === undefined) {
    return {};
  }
  const { hue, saturation } = matterXyToHueSaturation(state.rawX, state.rawY);
  const payload: Record<string, Record<string, unknown>> = {};
  for (const address of addresses) {
    // Same convention as registry resolvers: decoded values are strings.
    const decoded = String(
      address.xyColorComponent === "hue" ? hue : saturation
    );
    (payload[address.deviceId] ??= {})[address.paramId] = decoded;
    syncParamInstance(node, address, decoded);
  }
  return payload;
}

/**
 * Routes a CurrentX/CurrentY attribute report into the XY cache and, once the
 * pair is complete, onto the endpoint's XY-backed params.
 * @param node - Compiled Matter node the report belongs to.
 * @param update - Raw attribute report from the subscription adapter.
 * @returns Payload for the pair (empty while incomplete), or `undefined` when
 * the report is not an XY report for an XY-backed endpoint — the caller falls
 * through to its generic mapping.
 */
export function applyXyColorReport(
  node: ESPRMNeoMatterNode,
  update: MatterDeviceUpdate
): Record<string, Record<string, unknown>> | undefined {
  if (
    update.clusterId !== MatterXyColorControl.CLUSTER_ID ||
    (update.attributeId !== MatterXyColorControl.CURRENT_X_ATTRIBUTE &&
      update.attributeId !== MatterXyColorControl.CURRENT_Y_ATTRIBUTE) ||
    !node.matterNodeId
  ) {
    return undefined;
  }
  const addresses = xyColorAddressesFor(node, update.endpointId);
  if (addresses.length === 0) {
    return undefined;
  }
  const value = Number(update.value);
  if (!Number.isFinite(value)) {
    return undefined;
  }
  const state = stateFor(node.matterNodeId, update.endpointId);
  if (update.attributeId === MatterXyColorControl.CURRENT_X_ATTRIBUTE) {
    state.rawX = value;
  } else {
    state.rawY = value;
  }
  return projectXyState(node, addresses, state);
}

/**
 * One-shot CurrentX/CurrentY pair read for every XY-backed endpoint of a node
 * — the XY leg of the transport's `getParams`. Per-endpoint failures are
 * logged and skipped, matching the registry read loop's tolerance.
 * @returns Decoded values in the `getParams` result shape.
 */
export async function readXyColorParams(
  node: ESPRMNeoMatterNode,
  adapter: ESPRMNeoMatterControlAdapterInterface
): Promise<Record<string, Record<string, unknown>>> {
  const matterNodeId = node.matterNodeId;
  if (!matterNodeId) {
    return {};
  }
  const byEndpoint = new Map<number, ESPRMNeoMatterParamAddress[]>();
  for (const address of Object.values(node.matterParamIndex)) {
    if (address.xyColorComponent === undefined) {
      continue;
    }
    const group = byEndpoint.get(address.endpointId);
    if (group) {
      group.push(address);
    } else {
      byEndpoint.set(address.endpointId, [address]);
    }
  }
  const result: Record<string, Record<string, unknown>> = {};
  for (const [endpointId, addresses] of byEndpoint) {
    try {
      const [readX, readY] = await Promise.all([
        adapter.read(
          matterNodeId,
          endpointId,
          MatterXyColorControl.CLUSTER_ID,
          MatterXyColorControl.CURRENT_X_ATTRIBUTE
        ),
        adapter.read(
          matterNodeId,
          endpointId,
          MatterXyColorControl.CLUSTER_ID,
          MatterXyColorControl.CURRENT_Y_ATTRIBUTE
        ),
      ]);
      const x = Number(readX.success ? readX.value : NaN);
      const y = Number(readY.success ? readY.value : NaN);
      const state = stateFor(matterNodeId, endpointId);
      if (Number.isFinite(x)) state.rawX = x;
      if (Number.isFinite(y)) state.rawY = y;
      for (const [deviceId, params] of Object.entries(
        projectXyState(node, addresses, state)
      )) {
        Object.assign((result[deviceId] ??= {}), params);
      }
    } catch (error) {
      logger.debug("XY color pair read failed", {
        nodeId: node.nodeId,
        endpointId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return result;
}

/**
 * MoveToColor command fields (tags 0–4) in the Matter data-value dictionary
 * shape the native control bridge consumes (TLV encoding happens natively) —
 * the same wire convention app registry resolvers use for their invoke
 * payloads.
 */
function moveToColorCommandFields(
  colorX: number,
  colorY: number
): Record<string, unknown> {
  const unsignedField = (contextTag: number, value: number) => ({
    contextTag,
    data: { type: "UnsignedInteger", value },
  });
  return {
    type: "Structure",
    value: [
      unsignedField(0, colorX),
      unsignedField(1, colorY),
      unsignedField(2, 0), // TransitionTime
      unsignedField(3, 0), // OptionsMask
      unsignedField(4, 0), // OptionsOverride
    ],
  };
}

/** Current hue/sat of the endpoint: cached pair, else sibling param, else defaults. */
function currentComponents(
  node: ESPRMNeoMatterNode,
  addresses: ESPRMNeoMatterParamAddress[],
  state: XyColorState
): { hue: number; saturation: number } {
  if (state.rawX !== undefined && state.rawY !== undefined) {
    return matterXyToHueSaturation(state.rawX, state.rawY);
  }
  const fromParam = (component: "hue" | "saturation", fallback: number) => {
    const address = addresses.find((a) => a.xyColorComponent === component);
    const param = address
      ? findLiveParam(node, address.deviceId, address.paramId)
      : undefined;
    const value = Number(param?.value);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    hue: fromParam("hue", MatterXyColorControl.DEFAULT_HUE_DEG),
    saturation: fromParam(
      "saturation",
      MatterXyColorControl.DEFAULT_SATURATION_PCT
    ),
  };
}

/**
 * Writes one color component of an XY-backed endpoint by invoking
 * `MoveToColor` with the (X, Y) pair derived from the new component and the
 * sibling's current value, then reflects both components onto the live params
 * and the cache (a write is otherwise only visible once the device reports
 * X/Y back).
 * @param node - Compiled Matter node owning the param.
 * @param adapter - Native Matter control adapter.
 * @param address - XY-backed param address (`xyColorComponent` set).
 * @param value - New component value as the caller supplied it.
 */
export async function writeXyColorParam(
  node: ESPRMNeoMatterNode,
  adapter: ESPRMNeoMatterControlAdapterInterface,
  address: ESPRMNeoMatterParamAddress,
  value: unknown
): Promise<void> {
  const matterNodeId = node.matterNodeId;
  if (!matterNodeId) {
    throw new Error(`No Matter node id for XY color param ${address.paramId}`);
  }
  const edited = Number(value);
  if (!Number.isFinite(edited)) {
    throw new Error(
      `Invalid ${address.xyColorComponent} value for ${address.paramId}: ${String(value)}`
    );
  }
  const addresses = xyColorAddressesFor(node, address.endpointId);
  const state = stateFor(matterNodeId, address.endpointId);
  const current = currentComponents(node, addresses, state);
  const hue = address.xyColorComponent === "hue" ? edited : current.hue;
  const saturation =
    address.xyColorComponent === "saturation" ? edited : current.saturation;

  const { x, y } = hueSaturationToMatterXy(hue, saturation);
  const result = await adapter.invoke(
    matterNodeId,
    address.endpointId,
    MatterXyColorControl.CLUSTER_ID,
    MatterXyColorControl.MOVE_TO_COLOR_COMMAND_ID,
    moveToColorCommandFields(x, y)
  );
  if (!result.success) {
    throw new Error(result.error ?? "Matter MoveToColor invoke failed");
  }
  state.rawX = x;
  state.rawY = y;
  for (const sibling of addresses) {
    syncParamInstance(
      node,
      sibling,
      String(Math.round(sibling.xyColorComponent === "hue" ? hue : saturation))
    );
  }
}
