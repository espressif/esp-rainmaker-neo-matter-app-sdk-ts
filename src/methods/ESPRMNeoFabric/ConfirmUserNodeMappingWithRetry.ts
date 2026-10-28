/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { type SuccessResponse } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type {
  ESPRMNeoConfirmRetryOptions,
  ESPRMNeoConfirmUserNodeMappingRequest,
} from "../../types/io/input";
import { postConfirmUserNodeMappingWithRetry } from "../../services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers";

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Confirms the user-node mapping, retrying transient failures.
     *
     * Takes the same params as {@link ESPRMNeoFabric.confirmUserNodeMapping} so the
     * request body is the caller's to decide — a pure-Matter caller sends
     * `capabilities: ["matter"]`, a hybrid caller sends none — and only the retry
     * policy is added.
     *
     * @param params - Confirm request; body shape is passed through unchanged.
     * @param options - Retry policy; defaults to 3 attempts, 2 s apart.
     * @returns The confirm response, or the already-confirmed marker.
     */
    confirmUserNodeMappingWithRetry(
      params: ESPRMNeoConfirmUserNodeMappingRequest,
      options?: ESPRMNeoConfirmRetryOptions
    ): Promise<SuccessResponse>;
  }
}

ESPRMNeoFabric.prototype.confirmUserNodeMappingWithRetry = async function (
  params: ESPRMNeoConfirmUserNodeMappingRequest,
  options: ESPRMNeoConfirmRetryOptions = {}
): Promise<SuccessResponse> {
  return postConfirmUserNodeMappingWithRetry(this, params, options);
};
