/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type { ESPRMNGMatterCSRResult } from "../../types/io/input";
import { DEFAULT_CONFIRM_CAPABILITY } from "../constants";

/** Extracts a CSR string from native adapter generateCSR results. */
export function extractCsrFromResult(csrResult: ESPRMNGMatterCSRResult): string {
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
  fabric: ESPRMNGFabric,
  matterDetails?: { fabric_id?: string }
): string {
  return (
    matterDetails?.fabric_id ??
    fabric.fabricDetails?.fabric_id ??
    ""
  );
}

/**
 * The RMNG cloud's POST /node-assoc-requests/{requestId}/confirm endpoint is SINGLE-USE.
 * In the normal Android flow the HeadlessJS confirm task (rmngMatterConfirmCommissionTask)
 * consumes it first, so this SDK-side fallback confirm then sees the request as already
 * gone ("Invalid request ID"). Since the requestId was valid through /initiate, /verify and
 * full commissioning, that response means the user-node mapping is ALREADY confirmed — i.e.
 * success, not failure. Treating it as success makes confirm idempotent so a duplicate/late
 * confirm never marks an otherwise-successful commission as failed (whichever caller wins,
 * the other no-ops cleanly).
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

/** Confirms user-node mapping with retries (RMNG cloud eventual consistency). */
export async function confirmUserNodeMappingWithRetry(
  fabric: ESPRMNGFabric,
  requestId: string,
  maxRetries = 3,
  retryDelayMs = 2000
): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await fabric.confirmUserNodeMapping({
        requestId,
        capabilities: [DEFAULT_CONFIRM_CAPABILITY],
      });
      return;
    } catch (error) {
      // Single-use confirm already consumed by a prior successful confirm (e.g. the
      // HeadlessJS confirm task) → the mapping is already done; treat as success.
      if (isAlreadyConfirmedError(error)) {
        return;
      }
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  throw lastError;
}
