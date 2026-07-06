/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NodeCapabilityInfo } from "@espressif/rmng-base-sdk";
import { deriveMatterNodeIdFromThingName } from "../../../utils/helpers/matterNodeId";

const MATTER_OPERATIONAL_HEX_RE = /^[0-9a-fA-F]{16}$/;
const RAINMAKER_THING_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RmngNodeCapabilityContext {
  /** RMNG cloud node (`rmng` capability in node_details). */
  hasRmng: boolean;
  hasMatter: boolean;
  /** RMNG+Matter hybrid from matter capability metadata (not pure Matter). */
  isRainmakerMatter: boolean;
  matterNodeId?: string;
  rainmakerNodeId?: string;
}

/**
 * Reads a per-capability detail record (e.g.`matter`). The real RMNG wire
 * shape keeps these under a sibling `capability_details` map; an older shape used
 * `capabilities` itself as the keyed map. `details` is whichever map applies.
 */
function readDetailRecord(
  details: Record<string, unknown> | undefined,
  key: string
): Record<string, unknown> | undefined {
  const rec = details?.[key];
  return rec && typeof rec === "object" ? (rec as Record<string, unknown>) : undefined;
}

function normalizeMatterNodeId(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readRainmakerFlag(record: Record<string, unknown> | undefined): boolean {
  if (!record) {
    return false;
  }
  const flag = record.is_rainmaker ?? record.isRainmaker;
  return flag === true || flag === "true";
}

/** RMNG cloud thing name (UUID) vs Matter operational 64-bit hex. */
export function isRainmakerThingNodeId(nodeId: string): boolean {
  return RAINMAKER_THING_UUID_RE.test(nodeId.trim());
}

export function isMatterOperationalHexNodeId(nodeId: string): boolean {
  return MATTER_OPERATIONAL_HEX_RE.test(nodeId.trim());
}

/**
 * Derives Matter capability flags from an RMNG `node_details` entry.
 *
 * Wire shape (RMNG API schema `NodeCapabilityInfo`): `capabilities` is an ARRAY of
 * names (enum `rmng` | `matter`) and the per-capability data lives in a
 * sibling `capability_details` object. An earlier assumption treated `capabilities`
 * as a keyed object; both shapes are tolerated here so detection works regardless
 * of which the cloud returns.
 */
export function resolveRmngNodeCapabilityContext(
  info: NodeCapabilityInfo | undefined
): RmngNodeCapabilityContext {
  const rawCaps = (info as { capabilities?: unknown } | undefined)?.capabilities;
  const capNames: string[] = Array.isArray(rawCaps)
    ? rawCaps.filter((c): c is string => typeof c === "string")
    : rawCaps && typeof rawCaps === "object"
      ? Object.keys(rawCaps as Record<string, unknown>)
      : [];

  const details =
    (info as { capability_details?: Record<string, unknown> } | undefined)
      ?.capability_details ??
    // Legacy shape: `capabilities` was itself the keyed details map.
    (rawCaps && !Array.isArray(rawCaps) && typeof rawCaps === "object"
      ? (rawCaps as Record<string, unknown>)
      : undefined);

  const rmng = readDetailRecord(details, "rmng");
  const matter = readDetailRecord(details, "matter");

  const matterNodeId =
    normalizeMatterNodeId(matter?.matter_node_id) ??
    normalizeMatterNodeId(matter?.matterNodeId) ??
    normalizeMatterNodeId(rmng?.matter_node_id) ??
    normalizeMatterNodeId(rmng?.matterNodeId);

  const hasRmng = capNames.includes("rmng") || rmng != null;
  // Matter capability is determined by an explicit `matter` capability/detail
  // record or a Matter operational id — NOT by the presence of RMNG capability.
  // RMNG-only nodes have no matter_node_id and must read hasMatter=false.
  const hasMatter =
    capNames.includes("matter") || matter != null || Boolean(matterNodeId);

  const rainmakerNodeId =
    normalizeMatterNodeId(matter?.rainmaker_node_id) ??
    normalizeMatterNodeId(matter?.rainmakerNodeId) ??
    normalizeMatterNodeId(rmng?.rainmaker_node_id) ??
    normalizeMatterNodeId(rmng?.rainmakerNodeId);

  const isRainmakerMatter =
    readRainmakerFlag(matter) ||
    readRainmakerFlag(rmng) ||
    Boolean(rainmakerNodeId);

  return {
    hasRmng,
    hasMatter,
    isRainmakerMatter,
    matterNodeId,
    rainmakerNodeId,
  };
}

/**
 * RMNG+Matter hybrid: cloud RMNG thing with linked Matter operational id.
 */
export function isRmngHybridMatterCapability(
  ctx: RmngNodeCapabilityContext,
  nodeId?: string
): boolean {
  // Hybrid = an RMNG thing that ALSO carries a Matter operational id.
  // RMNG-only nodes have no matter_node_id and must not qualify as hybrid.
  if (!ctx.matterNodeId && !ctx.isRainmakerMatter) {
    return false;
  }
  if (ctx.hasRmng || ctx.isRainmakerMatter) {
    return true;
  }
  const trimmed = nodeId?.trim();
  if (trimmed && isRainmakerThingNodeId(trimmed) && ctx.matterNodeId) {
    return true;
  }
  return false;
}

export function isRmngPureMatterCapability(
  ctx: RmngNodeCapabilityContext,
  nodeId?: string
): boolean {
  if (isRmngHybridMatterCapability(ctx, nodeId)) {
    return false;
  }
  return ctx.hasMatter || Boolean(ctx.matterNodeId);
}

/**
 * Maps Matter operational hex id → owning RMNG thing id from node_details.
 */
export function collectMatterHexOwners(
  nodeDetails?: Record<string, NodeCapabilityInfo>
): Map<string, string> {
  const owners = new Map<string, string>();
  if (!nodeDetails) {
    return owners;
  }
  for (const [ownerId, info] of Object.entries(nodeDetails)) {
    const ctx = resolveRmngNodeCapabilityContext(info);
    if (ctx.matterNodeId) {
      owners.set(ctx.matterNodeId.toUpperCase(), ownerId);
    }
  }
  return owners;
}

/**
 * Skip fabric node_ids that duplicate a hybrid's Matter operational id.
 * The RMNG thing (UUID) owns config, shadow, and MQTT.
 */
export function isMatterHexAliasOfRainmakerThing(
  nodeId: string,
  matterHexOwners: Map<string, string>
): boolean {
  if (!isMatterOperationalHexNodeId(nodeId)) {
    return false;
  }
  const owner = matterHexOwners.get(nodeId.toUpperCase());
  return owner != null && owner !== nodeId;
}

/** True when cloud `/config` is unavailable for a Matter-only RMNG node. */
export function isNodeConfigUnavailableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  if (
    message.includes("Node has no config") ||
    message.includes("Node config could not be resolved")
  ) {
    return true;
  }
  if (typeof error === "object" && error != null && "status" in error) {
    return (error as { status?: number }).status === 500;
  }
  return false;
}

/**
 * Synthetic pure-Matter capability for a node known to live on a Matter fabric but
 * lacking inline `node_details` (e.g. a group payload that omitted node_details, or
 * a node whose cloud `/config` is absent). Mirrors a pure-Matter node: matter.
 */
export function buildSyntheticPureMatterCapability(
  nodeId: string
): RmngNodeCapabilityContext {
  return {
    hasRmng: false,
    hasMatter: true,
    isRainmakerMatter: false,
    matterNodeId: deriveMatterNodeIdFromThingName(nodeId),
  };
}

export function mergeCapabilityForConfigMissingRecovery(
  nodeId: string,
  existing: RmngNodeCapabilityContext
): RmngNodeCapabilityContext {
  if (existing.hasMatter || existing.matterNodeId) {
    return existing;
  }
  return buildSyntheticPureMatterCapability(nodeId);
}
