/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MATTER_LEVEL_MAX,
  HUE_DEGREES_MAX,
  MATTER_LOCAL_TRANSPORT_PARAM_ALIAS,
  RMNG_PARAMS,
} from "../constants";

/** Result of a single cluster command (used by executeClusterCommandForParam). */
export interface MatterLocalTransportCommandResult {
  success: boolean;
  error?: string;
}

/** Minimal adapter shape for Matter local transport cluster dispatch (avoids coupling to service types). */
export interface MatterLocalTransportAdapterShape {
  turnOn(matterNodeId: string, endpoint: number): Promise<MatterLocalTransportCommandResult>;
  turnOff(matterNodeId: string, endpoint: number): Promise<MatterLocalTransportCommandResult>;
  setLevel(matterNodeId: string, endpoint: number, level: number): Promise<MatterLocalTransportCommandResult>;
  setHueSaturation(
    matterNodeId: string,
    endpoint: number,
    hue: number,
    saturation: number
  ): Promise<MatterLocalTransportCommandResult>;
  setColorTemperature(
    matterNodeId: string,
    endpoint: number,
    colorTemperatureMireds: number
  ): Promise<MatterLocalTransportCommandResult>;
  getOnOffState?(matterNodeId: string, endpoint: number): Promise<{ value?: unknown } | unknown>;
  getLevel?(matterNodeId: string, endpoint: number): Promise<{ value?: unknown } | unknown>;
}

/**
 * Converts a Matter level value (0–254) to a percentage (0–100).
 *
 * @param level - Matter LevelControl attribute value (0–254).
 * @returns Percentage 0–100, rounded to integer.
 */
export function levelToPercent(level: number): number {
  return Math.round((level / MATTER_LEVEL_MAX) * 100);
}

/**
 * Converts a percentage (0–100) to a Matter level value (0–254).
 *
 * @param percent - Percentage 0–100.
 * @returns Matter level 0–254, rounded to integer.
 */
export function percentToLevel(percent: number): number {
  return Math.round((Number(percent) / 100) * MATTER_LEVEL_MAX);
}

/**
 * Converts hue in degrees (0–360) to Matter hue (0–254).
 *
 * @param hueDegrees - Hue in degrees (0–360).
 * @returns Matter hue value 0–254, rounded to integer.
 */
export function hueToMatter(hueDegrees: number): number {
  return Math.round((Number(hueDegrees) / HUE_DEGREES_MAX) * MATTER_LEVEL_MAX);
}

/**
 * Converts saturation percentage (0–100) to Matter saturation (0–254).
 *
 * @param percent - Saturation percentage 0–100.
 * @returns Matter saturation 0–254, rounded to integer.
 */
export function percentToSaturation(percent: number): number {
  return Math.round((Number(percent) / 100) * MATTER_LEVEL_MAX);
}

/**
 * Returns whether a value represents "on" for OnOff (power/state) params.
 *
 * @param value - Value from RMNG param payload.
 * @returns True if value is considered "on" (true, 1, or "on").
 */
export function isOnValue(value: unknown): boolean {
  return value === true || value === 1 || value === "on";
}

/**
 * Extracts the attribute value from an adapter read result.
 * Adapter may return { value } or the raw value.
 *
 * @param adapterResult - Result from getOnOffState, getLevel, etc.
 * @returns The attribute value, or the result itself if no .value property.
 */
export function extractAttributeValue(adapterResult: { value?: unknown } | unknown): unknown {
  if (
    adapterResult !== null &&
    typeof adapterResult === "object" &&
    "value" in adapterResult
  ) {
    return (adapterResult as { value: unknown }).value;
  }
  return adapterResult;
}

/**
 * Converts an extracted level (number or wrapper) to a numeric level for percent conversion.
 *
 * @param level - Raw level from adapter (number or { value: number }).
 * @returns Numeric level, or NaN if not convertible.
 */
export function levelToNumber(level: unknown): number {
  const value = extractAttributeValue(level);
  if (typeof value === "number") return value;
  const num = Number(value);
  return Number.isNaN(num) ? NaN : num;
}

/**
 * Dispatches a single RMNG param to the appropriate Matter cluster command.
 * Used by Matter local transport to translate param payloads into adapter calls.
 *
 * @param paramName - RMNG param name (e.g. Power, Brightness).
 * @param value - Param value from payload.
 * @param adapter - Matter control adapter (minimal shape).
 * @param matterNodeId - Matter node ID (hex string).
 * @param endpoint - Endpoint ID.
 * @returns Result with success flag and optional error message.
 */
export async function executeClusterCommandForParam(
  paramName: string,
  value: unknown,
  adapter: MatterLocalTransportAdapterShape,
  matterNodeId: string,
  endpoint: number
): Promise<MatterLocalTransportCommandResult> {
  const normalized = paramName.toLowerCase();

  try {
    switch (normalized) {
      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.POWER:
      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.ON:
      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.STATE:
        if (isOnValue(value)) {
          return adapter.turnOn(matterNodeId, endpoint);
        }
        return adapter.turnOff(matterNodeId, endpoint);

      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.BRIGHTNESS:
      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.LEVEL: {
        const level = percentToLevel(Number(value));
        return adapter.setLevel(matterNodeId, endpoint, level);
      }

      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.HUE: {
        const hue = hueToMatter(Number(value));
        return adapter.setHueSaturation(
          matterNodeId,
          endpoint,
          hue,
          MATTER_LEVEL_MAX
        );
      }

      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.SATURATION: {
        const sat = percentToSaturation(Number(value));
        return adapter.setHueSaturation(
          matterNodeId,
          endpoint,
          0,
          sat
        );
      }

      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.COLOR_TEMPERATURE:
      case MATTER_LOCAL_TRANSPORT_PARAM_ALIAS.CCT:
        return adapter.setColorTemperature(
          matterNodeId,
          endpoint,
          Number(value)
        );

      default:
        return { success: true };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Reads a basic set of device params (Power, Brightness) from the Matter adapter.
 * Used by Matter local transport getDeviceParams.
 *
 * @param adapter - Matter control adapter with optional getOnOffState and getLevel.
 * @param matterNodeId - Matter node ID (hex string).
 * @param endpoint - Endpoint ID.
 * @returns Param map with RMNG param names as keys (e.g. Power, Brightness).
 */
export async function readDeviceParamsFromAdapter(
  adapter: MatterLocalTransportAdapterShape,
  matterNodeId: string,
  endpoint: number
): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};

  if (adapter.getOnOffState) {
    const onOff = await adapter.getOnOffState(matterNodeId, endpoint);
    result[RMNG_PARAMS.POWER] = extractAttributeValue(onOff);
  }

  if (adapter.getLevel) {
    try {
      const level = await adapter.getLevel(matterNodeId, endpoint);
      const levelNum = levelToNumber(level);
      if (!Number.isNaN(levelNum)) {
        result[RMNG_PARAMS.BRIGHTNESS] = levelToPercent(levelNum);
      }
    } catch {
      // getLevel not supported or failed, skip Brightness
    }
  }

  return result;
}
