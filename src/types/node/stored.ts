/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterMetadataInterface } from "./api";

/** Persisted Matter node snapshot (commissioned / locally cached node). */
interface ESPRMNGMatterStoredNodeRecord {
  matterNodeId: string;
  rmngNodeId?: string;
  fabricId?: string;
  deviceName?: string;
  matterMetadata?: ESPRMNGMatterMetadataInterface;
  commissionedAt?: number;
}

export type { ESPRMNGMatterStoredNodeRecord };
