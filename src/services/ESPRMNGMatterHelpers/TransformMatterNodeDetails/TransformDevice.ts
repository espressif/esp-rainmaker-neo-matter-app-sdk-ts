/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterDevice } from "../../../ESPRMNGMatterDevice";
import { ESPRMNGMatterDeviceParam } from "../../../ESPRMNGMatterDeviceParam";
import type { ESPRMNGMatterMetadataInterface } from "../../../types/node/api";
import {
  MatterClusterSide,
  MatterTransformErrorCodes,
} from "../../../utils/constants";
import { formatHexId, parseHexId } from "./MatterParamCommon";
import { failSafeBuildAll } from "../../../utils/transformErrorHandling";
import {
  MatterMappedParam,
  clustersToDeviceParams,
} from "./TransformDeviceParam";

interface MatterMappedDevice {
  id: string;
  displayName: string;
  type: string;
  params?: MatterMappedParam[];
}

function buildESPRMNGMatterNodeDevice(
  node: ESPRMNGNode,
  device: MatterMappedDevice
): ESPRMNGMatterDevice {
  const nodeRef = new WeakRef(node);
  const matterDevice = new ESPRMNGMatterDevice(
    {
      id: device.id,
      displayName: device.displayName,
      type: device.type,
    },
    nodeRef
  );

  const matterParams =
    device.params?.map((param) => new ESPRMNGMatterDeviceParam(param, nodeRef)) ??
    [];

  (matterDevice as { params: ESPRMNGMatterDeviceParam[] }).params = matterParams;
  if (matterParams.length > 0) {
    (matterDevice as { primaryParam?: ESPRMNGMatterDeviceParam }).primaryParam =
      matterParams[0];
  }

  return matterDevice;
}

function buildESPRMNGMatterNodeDevices(
  matterMeta: ESPRMNGMatterMetadataInterface
): MatterMappedDevice[] {
  if (!matterMeta.endpoints) {
    return [];
  }

  const legacyDeviceName = matterMeta.deviceName;

  const devices = failSafeBuildAll(
    MatterTransformErrorCodes.DEVICE_TRANSFORM_FAILURE,
    Object.entries(matterMeta.endpoints),
    ([endpointKey, endpointData]) => {
      const endpointId = parseHexId(endpointKey);
      if (endpointId === undefined || endpointId === 0) {
        return undefined;
      }

      const deviceId = formatHexId(endpointId);
      const deviceType = String(matterMeta.deviceType ?? deviceId);
      const deviceParams = [
        ...clustersToDeviceParams(
          endpointData?.clusters?.servers,
          MatterClusterSide.SERVER,
          endpointId,
          deviceId
        ),
        ...clustersToDeviceParams(
          endpointData?.clusters?.clients,
          MatterClusterSide.CLIENT,
          endpointId,
          deviceId
        ),
      ];

      if (deviceParams.length === 0) {
        return undefined;
      }

      return {
        id: deviceId,
        displayName:
          legacyDeviceName && endpointId === 1
            ? legacyDeviceName
            : `Endpoint ${formatHexId(endpointId)}`,
        type: `matter:${deviceType}`,
        params: deviceParams,
      };
    },
    ([endpointKey]) => ({ endpointKey })
  );

  return devices.sort(
    (left, right) =>
      (parseHexId(left.id) ?? 0) - (parseHexId(right.id) ?? 0)
  );
}

function transformMatterNodeDevices(
  node: ESPRMNGNode,
  matterMeta?: ESPRMNGMatterMetadataInterface,
  registryDevices?: MatterMappedDevice[],
): void {
  const devices =
    registryDevices ?? buildESPRMNGMatterNodeDevices(matterMeta ?? {});
  if (devices.length === 0) {
    return;
  }

  node.devices = failSafeBuildAll(
    MatterTransformErrorCodes.DEVICE_INSTANTIATION_FAILURE,
    devices,
    (device) => buildESPRMNGMatterNodeDevice(node, device),
    (device) => ({ deviceId: device.id, deviceType: device.type })
  );
}

export {
  MatterMappedDevice,
  buildESPRMNGMatterNodeDevices,
  buildESPRMNGMatterNodeDevice,
  transformMatterNodeDevices,
};
