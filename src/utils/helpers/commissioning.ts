/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type {
  ESPRMNeoConfirmMatterNodeRequest,
  ESPRMNeoMatterCSRResult,
} from "../../types/io/input";
import { ESPRMNeoMatterNodeType, MatterNodeTypes } from "../constants";

const nodeTypeLogger = new Logger("resolveConfirmNodeType");

/** Extracts a CSR string from native adapter generateCSR results. */
export function extractCsrFromResult(
  csrResult: ESPRMNeoMatterCSRResult
): string {
  if (typeof csrResult?.csr === "string" && csrResult.csr.trim().length > 0) {
    return csrResult.csr.trim();
  }
  const body = csrResult?.requestBody;
  if (typeof body === "string" && body.trim().length > 0) {
    return body.trim();
  }
  if (body && typeof body === "object" && typeof body.csr === "string") {
    return body.csr.trim();
  }
  throw new Error("Native generateCSR did not return a CSR");
}

/** Normalizes native commissioning event payloads (requestBody / requestData / flat). */
export function normalizeCommissioningEventRecord(
  event: Record<string, unknown>
): Record<string, unknown> {
  return (
    (event.requestBody as Record<string, unknown> | undefined) ??
    (event.requestData as Record<string, unknown> | undefined) ??
    event
  );
}

export function resolveFabricIdFromDetails(
  fabric: ESPRMNeoFabric,
  matterDetails?: { fabric_id?: string }
): string {
  return matterDetails?.fabric_id ?? fabric.fabricDetails?.fabric_id ?? "";
}

/**
 * Resolves the pure-vs-hybrid node classification for a confirm request.
 *
 * The explicit `nodeType` is the authoritative, typed contract and always wins.
 * When it is absent the fallbacks are `metadata.Matter.isRainmaker` — the flag
 * native derives by probing endpoint 0 for the RainMaker cluster — and
 * `rainmakerNodeId`, a node id native already read off that cluster.
 *
 * NOTE: this answers "does the device expose the RainMaker Matter cluster",
 * NOT "does it have a RainMaker cloud config". Mirror-style firmware is hybrid
 * yet exposes no such cluster, so never gate a CLOUD operation on this.
 */
export function resolveConfirmNodeType(
  request: Partial<ESPRMNeoConfirmMatterNodeRequest>,
  rainmakerNodeId?: string
): ESPRMNeoMatterNodeType {
  const matterMeta = (request.metadata as Record<string, unknown> | undefined)
    ?.Matter as Record<string, unknown> | undefined;
  const isRainmakerFlag = matterMeta?.isRainmaker;
  const metadataSaysHybrid =
    isRainmakerFlag === true ||
    isRainmakerFlag === "true" ||
    (rainmakerNodeId !== undefined && rainmakerNodeId.trim() !== "");

  if (request.nodeType) {
    const explicitlyPure = request.nodeType === MatterNodeTypes.PURE_MATTER;
    if (explicitlyPure && metadataSaysHybrid) {
      nodeTypeLogger.warn(
        "nodeType conflicts with metadata.Matter.isRainmaker; honouring nodeType",
        { nodeType: request.nodeType }
      );
    }
    return explicitlyPure
      ? ESPRMNeoMatterNodeType.pureMatter
      : ESPRMNeoMatterNodeType.rmneoMatter;
  }

  return metadataSaysHybrid
    ? ESPRMNeoMatterNodeType.rmneoMatter
    : ESPRMNeoMatterNodeType.pureMatter;
}

/** Strips `0x` and case so two node ids compare as identities. */
function canonicalNodeId(value?: string): string {
  const trimmed = value?.trim() ?? "";
  const body = /^0x/i.test(trimmed) ? trimmed.slice(2) : trimmed;
  return body.toLowerCase();
}

/**
 * Classifies a node from the identities the CLOUD minted at `/verify`: it sets
 * `node_id === matter_node_id` for a pure Matter node and a distinct RainMaker
 * node id for anything else. Unlike the endpoint-0 probe behind
 * `resolveConfirmNodeType` this is right for mirror firmware, which is hybrid
 * yet exposes no RainMaker cluster. `undefined` when either id is missing.
 */
export function resolveCloudNodeType(
  neoNodeId?: string,
  matterNodeId?: string
): ESPRMNeoMatterNodeType | undefined {
  const neo = canonicalNodeId(neoNodeId);
  const matter = canonicalNodeId(matterNodeId);
  if (!neo || !matter) {
    return undefined;
  }
  return neo === matter
    ? ESPRMNeoMatterNodeType.pureMatter
    : ESPRMNeoMatterNodeType.rmneoMatter;
}

/**
 * Narrows a probe-derived classification with the cloud's own verdict, for the
 * cloud operations the probe must never gate on its own.
 *
 * Only ever demotes pure to hybrid: a probe that already found the RainMaker
 * cluster is a positive assertion and stands, so this can shrink but never grow
 * the set of nodes treated as pure Matter.
 */
export function reconcileNodeTypeWithCloud(
  probeNodeType: ESPRMNeoMatterNodeType,
  neoNodeId?: string,
  matterNodeId?: string
): ESPRMNeoMatterNodeType {
  if (probeNodeType === ESPRMNeoMatterNodeType.rmneoMatter) {
    return probeNodeType;
  }
  if (
    resolveCloudNodeType(neoNodeId, matterNodeId) ===
    ESPRMNeoMatterNodeType.rmneoMatter
  ) {
    nodeTypeLogger.debug(
      "cloud minted a distinct RainMaker node id; node is hybrid, not pure",
      { neoNodeId, matterNodeId }
    );
    return ESPRMNeoMatterNodeType.rmneoMatter;
  }
  return probeNodeType;
}

/**
 * The RMNeo cloud's POST /node-assoc-requests/{requestId}/confirm endpoint is SINGLE-USE.
 * In the normal Android flow the HeadlessJS confirm task (rmneoMatterConfirmCommissionTask)
 * consumes it first, so this SDK-side fallback confirm then sees the request as already
 * gone ("Invalid request ID"). Since the requestId was valid through /initiate, /verify and
 * full commissioning, that response means the user-node mapping is ALREADY confirmed — i.e.
 * success, not failure. Treating it as success makes confirm idempotent so a duplicate/late
 * confirm never marks an otherwise-successful commission as failed (whichever caller wins,
 * the other no-ops cleanly).
 *
 * Per the platform spec this endpoint declares only 200/400/401/500, and the
 * already-consumed case arrives as 400 "Invalid request ID". The 404/409 checks
 * are kept deliberately: this deployment is known to return codes the spec omits
 * (see `getNodeConfig`, which maps an undeclared 404 alongside the documented
 * 500). Genuine failures — "Group ID mismatch", "Request not in verified status"
 * — are intentionally not matched here and still propagate.
 */
export function isAlreadyConfirmedError(error: unknown): boolean {
  const e = error as
    | { status?: number; responseData?: { message?: string }; message?: string }
    | undefined;
  if (e?.status === 404 || e?.status === 409) {
    return true;
  }
  const message = (e?.responseData?.message ?? e?.message ?? "").toLowerCase();
  return (
    message.includes("invalid request id") ||
    message.includes("request not found") ||
    message.includes("already confirmed") ||
    message.includes("already mapped")
  );
}
