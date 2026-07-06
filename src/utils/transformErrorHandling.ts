/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { MatterTransformErrorCodes } from "./constants";
import { matterTransformErrorMessages } from "./error/errorMessages";

const logger = new Logger("MatterTransform");

type MatterTransformErrorCode =
  (typeof MatterTransformErrorCodes)[keyof typeof MatterTransformErrorCodes];

type FailSafeBuildContext = Record<string, unknown>;

type TransformErrorLogContext = FailSafeBuildContext & {
  reason?: string;
};

function logTransformError(
  code: MatterTransformErrorCode,
  context: TransformErrorLogContext = {}
): void {
  const { reason, ...details } = context;

  logger.warn(matterTransformErrorMessages[code], {
    code,
    ...details,
    ...(reason !== undefined ? { reason } : {}),
  });
}

function failSafeBuild<T>(
  code: MatterTransformErrorCode,
  context: FailSafeBuildContext,
  fn: () => T
): T | undefined {
  try {
    return fn();
  } catch (error) {
    logTransformError(code, {
      ...context,
      reason: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

function failSafeBuildAll<T, R>(
  code: MatterTransformErrorCode,
  items: readonly T[],
  fn: (item: T, index: number) => R | undefined,
  contextForItem?: (item: T, index: number) => FailSafeBuildContext
): R[] {
  const results: R[] = [];

  items.forEach((item, index) => {
    const context = contextForItem?.(item, index) ?? { index };
    const mapped = failSafeBuild(code, context, () => fn(item, index));
    if (mapped !== undefined) {
      results.push(mapped);
    }
  });

  return results;
}

export { failSafeBuild, failSafeBuildAll, logTransformError };
export type {
  MatterTransformErrorCode,
  FailSafeBuildContext,
  TransformErrorLogContext,
};
