/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoConfirmRetryOptions } from "../../types/io/input";
import {
  CONFIRM_RETRY_DELAY_MS,
  CONFIRM_RETRY_MAX_ATTEMPTS,
} from "../constants";

/**
 * Runs `attempt` up to `maxRetries` times with a fixed delay between
 * failures and rethrows the last error once the budget is spent. The
 * defaults are the confirm retry policy (cloud eventual consistency).
 * @param attempt - The operation; receives the 1-based attempt number.
 * @param options - Attempt budget and delay overrides.
 * @param onFailure - Observer for each failed attempt (logging).
 */
export async function retryBounded<T>(
  attempt: (attemptNumber: number) => Promise<T>,
  options: ESPRMNeoConfirmRetryOptions = {},
  onFailure?: (error: unknown, attemptNumber: number) => void
): Promise<T> {
  const maxRetries = options.maxRetries ?? CONFIRM_RETRY_MAX_ATTEMPTS;
  const retryDelayMs = options.retryDelayMs ?? CONFIRM_RETRY_DELAY_MS;
  let lastError: unknown;

  for (let attemptNumber = 1; attemptNumber <= maxRetries; attemptNumber++) {
    try {
      return await attempt(attemptNumber);
    } catch (error) {
      lastError = error;
      onFailure?.(error, attemptNumber);
      if (attemptNumber < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  throw lastError;
}
