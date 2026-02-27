/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterNodeDevice,
  ESPRMNGMatterNodeParam,
  ESPRMNGMatterMetadataShape,
} from "../../types/ESPRMNGMatterNode";
import {
  CDFDataType,
  CDFDeviceType,
  CDFLevelBounds,
  CDFParamType,
  DEFAULT_MATTER_DEVICE_NAME,
  MATTER_DEVICE_TYPE_TO_RAINMAKER,
  MATTER_DEVICE_TYPES_WITH_COLOR,
  MATTER_DEVICE_TYPES_WITH_LEVEL,
  RMNG_PARAMS,
} from "../../utils/constants";
import { createSimpleCdfParam } from "../../utils/helpers/matterNode";

const logger = new Logger("buildDevicesFromMatterMetadata");

/**
 * Builds a single synthetic device from Matter metadata (pure-Matter fallback).
 *
 * @param matterMetadata - Matter metadata from app-level discovery or commissioning.
 * @param storedParams - Cached param values.
 * @param _matterNodeId - Matter node ID (reserved for future use).
 * @param matterSetValueFactory - Factory for local Matter setValue.
 * @returns Array of CDF device descriptors (single device for pure-Matter).
 */
export function buildDevicesFromMatterMetadata(
  matterMetadata: ESPRMNGMatterMetadataShape | Record<string, unknown>,
  storedParams?: Record<string, unknown>,
  _matterNodeId?: string,
  matterSetValueFactory?: (deviceName: string, paramName: string) => (value: unknown) => Promise<void>
): ESPRMNGMatterNodeDevice[] {
  logger.debug("buildDevicesFromMatterMetadata called");

  const meta = matterMetadata as ESPRMNGMatterMetadataShape;
  const deviceType = meta.deviceType ?? meta.endpoints?.[0]?.deviceType;
  const deviceName = meta.deviceName ?? DEFAULT_MATTER_DEVICE_NAME;
  const rainmakerType =
    deviceType != null
      ? (MATTER_DEVICE_TYPE_TO_RAINMAKER[deviceType] ?? CDFDeviceType.LIGHTBULB)
      : CDFDeviceType.LIGHTBULB;
  const supportsLevel = (MATTER_DEVICE_TYPES_WITH_LEVEL as readonly number[]).includes(deviceType ?? 0);
  const supportsColor = (MATTER_DEVICE_TYPES_WITH_COLOR as readonly number[]).includes(deviceType ?? 0);

  const noop = async (_: unknown) => {};
  const setVal = matterSetValueFactory ?? (() => noop);

  const paramsStore = storedParams as Record<string, unknown> | undefined;
  const params = buildParamsFromMetadata(deviceName, paramsStore, setVal, supportsLevel, supportsColor);

  const devices: ESPRMNGMatterNodeDevice[] = [
    {
      name: deviceName,
      type: rainmakerType,
      params,
      displayName: deviceName,
      operations: { getParams: async () => params },
      _raw: {},
    },
  ];

  logger.debug("buildDevicesFromMatterMetadata completed", `${devices.length} device(s)`);
  return devices;
}

/**
 * Builds CDF params for a pure-Matter device based on supported capabilities.
 *
 * @param deviceName - Device name for setValue operations.
 * @param paramsStore - Cached param values.
 * @param setVal - Factory for setValue per (deviceName, paramName).
 * @param supportsLevel - Whether device supports brightness.
 * @param supportsColor - Whether device supports hue/saturation.
 * @returns Array of CDF param descriptors.
 */
function buildParamsFromMetadata(
  deviceName: string,
  paramsStore: Record<string, unknown> | undefined,
  setVal: (deviceName: string, paramName: string) => (value: unknown) => Promise<void>,
  supportsLevel: boolean,
  supportsColor: boolean
): ESPRMNGMatterNodeParam[] {
  const params: ESPRMNGMatterNodeParam[] = [
    createSimpleCdfParam(
      RMNG_PARAMS.POWER,
      CDFParamType.POWER,
      CDFDataType.BOOL,
      paramsStore?.[RMNG_PARAMS.POWER],
      setVal(deviceName, RMNG_PARAMS.POWER)
    ),
  ];

  if (supportsLevel) {
    params.push(
      createSimpleCdfParam(
        RMNG_PARAMS.BRIGHTNESS,
        CDFParamType.BRIGHTNESS,
        CDFDataType.INT,
        paramsStore?.[RMNG_PARAMS.BRIGHTNESS],
        setVal(deviceName, RMNG_PARAMS.BRIGHTNESS),
        CDFLevelBounds
      )
    );
  }

  if (supportsColor) {
    params.push(
      createSimpleCdfParam(
        RMNG_PARAMS.HUE,
        CDFParamType.HUE,
        CDFDataType.INT,
        paramsStore?.[RMNG_PARAMS.HUE],
        setVal(deviceName, RMNG_PARAMS.HUE),
        CDFLevelBounds
      ),
      createSimpleCdfParam(
        RMNG_PARAMS.SATURATION,
        CDFParamType.SATURATION,
        CDFDataType.INT,
        paramsStore?.[RMNG_PARAMS.SATURATION],
        setVal(deviceName, RMNG_PARAMS.SATURATION),
        CDFLevelBounds
      )
    );
  }

  return params;
}
