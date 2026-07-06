/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGStorage } from "@espressif/rmng-base-sdk";

const MATTER_STORAGE_PREFIX = "matter.";

/** AsyncStorage / ESPRMNGStorage suffix for persisted Matter metadata records. */
export const MATTER_LOCAL_METADATA_STORAGE_SUFFIX = "matter_metadata";

function storageKey(nodeId: string, suffix: string): string {
  return `${MATTER_STORAGE_PREFIX}${nodeId}.${suffix}`;
}

/**
 * Loads the persisted Matter metadata record for an RMNG node id.
 * Record shape matches app `matterLocalStorage`: `{ matter_data?, deviceName?, ... }`.
 */
export async function loadLocalMatterMetadataRecord(
  rmngNodeId: string
): Promise<Record<string, unknown> | null> {
  if (!rmngNodeId) {
    return null;
  }

  try {
    const raw = await ESPRMNGStorage.getItem(
      storageKey(rmngNodeId, MATTER_LOCAL_METADATA_STORAGE_SUFFIX)
    );
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
