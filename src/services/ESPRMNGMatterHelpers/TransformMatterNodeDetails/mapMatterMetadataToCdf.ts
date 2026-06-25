/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPRMNGMatterNodeBuildOptions,
  ESPRMNGMatterNodeDevice,
  ESPRMNGMatterNodeParam,
} from "../../../types/node";
import type { ESPRMNGMatterMetadataInterface } from "../../../types/node/api";
import { buildNodeConfig } from "./ProcessMatter";
import type { ESPRMNGMatterNodeConfigShape } from "./ProcessMatter";
import type { MatterMappedDevice } from "./TransformDevice";
import type { MatterMappedParam } from "./TransformDeviceParam";
import type { MatterMappedService } from "./TransformService";

export function hasRegistryStyleEndpoints(
  matterMeta: ESPRMNGMatterMetadataInterface
): boolean {
  return (
    matterMeta.endpoints != null &&
    typeof matterMeta.endpoints === "object" &&
    !Array.isArray(matterMeta.endpoints)
  );
}

function mapParamToCdf(
  param: MatterMappedParam,
  deviceName: string,
  options: ESPRMNGMatterNodeBuildOptions,
  rawNodeId: string,
  rawGroupId: string
): ESPRMNGMatterNodeParam {
  const paramName = param.id || param.type;
  const setValue = options.matterSetValueFactory
    ? options.matterSetValueFactory(deviceName, paramName)
    : options.setValueFactory
      ? options.setValueFactory(rawNodeId, rawGroupId, deviceName, paramName)
      : undefined;

  return {
    name: paramName,
    type: param.type,
    dataType: param.dataType,
    properties: param.properties,
    value: param.value,
    uiType: param.uiType,
    bounds: param.bounds,
    operations: setValue ? { setValue } : undefined,
    _raw: param,
  };
}

function mapDeviceToCdf(
  device: MatterMappedDevice,
  options: ESPRMNGMatterNodeBuildOptions,
  rawNodeId: string,
  rawGroupId: string
): ESPRMNGMatterNodeDevice {
  const params = (device.params ?? []).map((param) =>
    mapParamToCdf(param, device.id, options, rawNodeId, rawGroupId)
  );

  return {
    name: device.id,
    displayName: device.displayName,
    type: device.type,
    params,
    operations: {
      getParams: async () => params,
    },
    _raw: device,
  };
}

function mapServiceToCdf(service: MatterMappedService): Record<string, unknown> {
  return {
    id: service.id,
    name: service.id,
    type: service.type,
    params: (service.params ?? []).map((param) => ({
      id: param.id || param.type,
      name: param.id || param.type,
      type: param.type,
      dataType: param.dataType,
      properties: param.properties,
      value: param.value,
      serviceId: service.id,
      clusterId: param.clusterId,
      endpointId: param.endpointId,
      matterAttributeId: param.matterAttributeId,
    })),
  };
}

export function buildCdfPayloadFromMatterMetadata(
  matterMeta: ESPRMNGMatterMetadataInterface,
  options: ESPRMNGMatterNodeBuildOptions,
  rawNodeId: string,
  rawGroupId: string,
  registryNodeConfig?: ESPRMNGMatterNodeConfigShape | null,
): { devices: ESPRMNGMatterNodeDevice[]; services: Record<string, unknown>[] } {
  const nodeConfig =
    registryNodeConfig ?? buildNodeConfig(matterMeta);
  if (!nodeConfig) {
    return { devices: [], services: [] };
  }

  return {
    devices: nodeConfig.devices.map((device) =>
      mapDeviceToCdf(device, options, rawNodeId, rawGroupId)
    ),
    services: nodeConfig.services.map(mapServiceToCdf),
  };
}
