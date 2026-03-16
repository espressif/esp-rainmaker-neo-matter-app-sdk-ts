/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterNodeDevice,
  ESPRMNGMatterNodeParam,
} from "../../types/ESPRMNGMatterNode";
import {
  CDFDataType,
  CDFDeviceType,
  CDFLevelBounds,
  CDFParamType,
  CDFUiType,
  DEFAULT_MATTER_DEVICE_NAME,
  MatterAttributeId,
  MatterClusterId,
  NodeConfigKeys,
  RMNG_PARAMS,
} from "../../utils/constants";
import {
  clusterIdsFromRecord,
  createCdfParamConfig,
} from "../../utils/helpers/matterNode";

const logger = new Logger("BuildDevicesFromEndpoints");

/**
 * Resolves rainmaker device type from cluster support (on/off, level, color).
 *
 * @param hasOnOff - Endpoint has OnOff cluster.
 * @param hasLevel - Endpoint has LevelControl cluster.
 * @param hasColor - Endpoint has ColorControl cluster.
 * @returns Rainmaker CDF device type.
 */
function resolveRainmakerDeviceType(
  hasOnOff: boolean,
  hasLevel: boolean,
  hasColor: boolean
): string {
  if (hasOnOff && !hasLevel && !hasColor) {
    return CDFDeviceType.SWITCH;
  }
  return CDFDeviceType.LIGHTBULB;
}

/**
 * Builds params for an endpoint based on supported clusters.
 *
 * @param hasOnOff - Endpoint has OnOff cluster.
 * @param hasLevel - Endpoint has LevelControl cluster.
 * @param hasColor - Endpoint has ColorControl cluster.
 * @param deviceParams - Cached param values for this device.
 * @param deviceName - Device name for setValue.
 * @param setValueFactory - Factory for MQTT/cloud setValue.
 * @param nodeId - RMNG node ID.
 * @param groupId - Group ID.
 * @returns Array of CDF param descriptors.
 */
function buildParamsForEndpoint(
  hasOnOff: boolean,
  hasLevel: boolean,
  hasColor: boolean,
  deviceParams: Record<string, unknown>,
  deviceName: string,
  setValueFactory: (
    nodeId: string,
    groupId: string,
    deviceName: string,
    paramName: string
  ) => (value: unknown) => Promise<void>,
  nodeId: string,
  groupId: string
): ESPRMNGMatterNodeParam[] {
  const params: ESPRMNGMatterNodeParam[] = [];

  if (hasOnOff) {
    params.push(
      createCdfParamConfig(
        RMNG_PARAMS.POWER,
        CDFParamType.POWER,
        CDFDataType.BOOL,
        CDFUiType.TOGGLE,
        deviceParams[RMNG_PARAMS.POWER],
        MatterClusterId.ON_OFF,
        MatterAttributeId.ON_OFF,
        setValueFactory(nodeId, groupId, deviceName, RMNG_PARAMS.POWER)
      )
    );
  }
  if (hasLevel) {
    params.push(
      createCdfParamConfig(
        RMNG_PARAMS.BRIGHTNESS,
        CDFParamType.BRIGHTNESS,
        CDFDataType.INT,
        CDFUiType.SLIDER,
        deviceParams[RMNG_PARAMS.BRIGHTNESS],
        MatterClusterId.LEVEL_CONTROL,
        MatterAttributeId.CURRENT_LEVEL,
        setValueFactory(nodeId, groupId, deviceName, RMNG_PARAMS.BRIGHTNESS),
        CDFLevelBounds
      )
    );
  }
  if (hasColor) {
    params.push(
      createCdfParamConfig(
        RMNG_PARAMS.HUE,
        CDFParamType.HUE,
        CDFDataType.INT,
        CDFUiType.SLIDER,
        deviceParams[RMNG_PARAMS.HUE],
        MatterClusterId.COLOR_CONTROL,
        MatterAttributeId.CURRENT_HUE,
        setValueFactory(nodeId, groupId, deviceName, RMNG_PARAMS.HUE),
        CDFLevelBounds
      ),
      createCdfParamConfig(
        RMNG_PARAMS.SATURATION,
        CDFParamType.SATURATION,
        CDFDataType.INT,
        CDFUiType.SLIDER,
        deviceParams[RMNG_PARAMS.SATURATION],
        MatterClusterId.COLOR_CONTROL,
        MatterAttributeId.CURRENT_SATURATION,
        setValueFactory(nodeId, groupId, deviceName, RMNG_PARAMS.SATURATION),
        CDFLevelBounds
      )
    );
  }

  return params;
}

/**
 * Builds CDF-style devices from cloud endpoint config (data_model: "matter").
 *
 * @param endpoints - Endpoint config keyed by endpoint ID.
 * @param info - Device info (name, type).
 * @param nodeId - RMNG node ID.
 * @param groupId - Group ID.
 * @param setValueFactory - Factory for MQTT/cloud setValue.
 * @param storedParams - Cached param values per device.
 * @returns Array of CDF device descriptors.
 */
export function buildDevicesFromEndpoints(
  endpoints: Record<
    string,
    { clusters?: { servers?: Record<string, unknown> }; [key: string]: unknown }
  >,
  info: { name?: string; type?: string } | undefined,
  nodeId: string,
  groupId: string,
  setValueFactory: (
    nodeId: string,
    groupId: string,
    deviceName: string,
    paramName: string
  ) => (value: unknown) => Promise<void>,
  storedParams?: Record<string, unknown>
): ESPRMNGMatterNodeDevice[] {
  logger.debug("buildDevicesFromEndpoints called", { nodeId, groupId });

  const deviceName = info?.name ?? DEFAULT_MATTER_DEVICE_NAME;
  const devices: ESPRMNGMatterNodeDevice[] = [];

  for (const [epKey, epValue] of Object.entries(endpoints)) {
    const clusters = epValue?.[NodeConfigKeys.CLUSTERS] as
      | { servers?: Record<string, unknown> }
      | undefined;
    const serverClusters =
      (clusters?.[NodeConfigKeys.SERVERS] as Record<string, unknown>) ?? {};
    const clusterIds = clusterIdsFromRecord(serverClusters);

    if (clusterIds.length === 0) continue;

    const hasOnOff = clusterIds.includes(MatterClusterId.ON_OFF);
    const hasLevel = clusterIds.includes(MatterClusterId.LEVEL_CONTROL);
    const hasColor = clusterIds.includes(MatterClusterId.COLOR_CONTROL);

    if (!hasOnOff && !hasLevel && !hasColor) continue;

    const rainmakerType = resolveRainmakerDeviceType(hasOnOff, hasLevel, hasColor);
    const deviceParams =
      (storedParams?.[deviceName] as Record<string, unknown>) ??
      storedParams ??
      {};
    const params = buildParamsForEndpoint(
      hasOnOff,
      hasLevel,
      hasColor,
      deviceParams,
      deviceName,
      setValueFactory,
      nodeId,
      groupId
    );

    devices.push({
      name: deviceName,
      type: rainmakerType,
      params,
      displayName: deviceName,
      operations: { getParams: async () => params },
      _raw: { endpointKey: epKey, clusterIds },
    });
  }

  logger.debug("buildDevicesFromEndpoints completed", `${devices.length} devices`);
  return devices;
}
