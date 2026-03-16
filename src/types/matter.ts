/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Re-exports and legacy aliases for Matter types. Prefer types/input and types/output.
 */

import type { ESPRMNGMatterCapabilityResponse } from "./output";
import type { ESPRMNGIssueUserNoCResponse } from "./output";
import type { ESPRMNGIssueUserNoCRequest } from "./input";

export type { ESPRMNGMatterCapabilityResponse, ESPRMNGIssueUserNoCResponse };

/** @deprecated Use ESPRMNGMatterCapabilityResponse from types/output. */
export type MatterCapabilityResponse = ESPRMNGMatterCapabilityResponse;

/** @deprecated Use ESPRMNGIssueUserNoCResponse from types/output. */
export type MatterNOCResponse = ESPRMNGIssueUserNoCResponse;

/** @deprecated Use ESPRMNGIssueUserNoCRequest from types/input. */
export interface MatterNOCRequest extends ESPRMNGIssueUserNoCRequest {}
