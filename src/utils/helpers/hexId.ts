/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { HEX_PREFIX, PARSE_RADIX } from "../constants";

/**
 * Parses a Matter id (`"0x1"`, `"1"`, `1`) into a non-negative number. A list
 * yields its first entry: an endpoint advertises a LIST of device types (EP0
 * is [0x16, 0x12]) and the config contract carries the primary one as `dt`.
 */
export function parseHexId(value: unknown): number | undefined {
  if (Array.isArray(value)) {
    return parseHexId(value[0]);
  }
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = trimmed.toLowerCase().startsWith(HEX_PREFIX)
    ? parseInt(trimmed.slice(HEX_PREFIX.length), PARSE_RADIX.HEX)
    : parseInt(trimmed, PARSE_RADIX.DECIMAL);
  return Number.isNaN(parsed) || parsed < 0 ? undefined : parsed;
}

/** Matter list attribute → ids, dropping anything that is not one. */
export function toIdList(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value
    .map((entry) => parseHexId(entry))
    .filter((id): id is number => id !== undefined);
}

/** Formats a numeric id as `"0x1"`, zero-padded to `padTo` hex digits when given. */
export function formatHexId(id: number, padTo = 0): string {
  const hex = id.toString(PARSE_RADIX.HEX);
  return HEX_PREFIX + (padTo > 0 ? hex.padStart(padTo, "0") : hex);
}
