/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterMetadataInterface } from "../../../types/node/api";
import { MatterTransformErrorCodes } from "../../../utils/constants";
import { failSafeBuild, logTransformError } from "../../../utils/transformErrorHandling";
import { extractMatterMetadata, isMatterNode } from "../../../utils/matterNodeUtils";
import {
  MatterMappedDevice,
  buildESPRMNGMatterNodeDevices,
} from "./TransformDevice";
import {
  MatterMappedService,
  buildESPRMNGMatterNodeServices,
} from "./TransformService";

export interface ESPRMNGMatterNodeConfigShape {
  configVersion: string;
  info: {
    name: string;
    type: string;
    model: string;
    firmwareVersion: string;
  };
  devices: MatterMappedDevice[];
  services: MatterMappedService[];
}

function buildNodeConfig(
  matterMeta?: ESPRMNGMatterMetadataInterface
): ESPRMNGMatterNodeConfigShape | undefined {
  if (!matterMeta) {
    return undefined;
  }

  const devices =
    failSafeBuild(
      MatterTransformErrorCodes.NODE_CONFIG_DEVICES_TRANSFORM_FAILURE,
      { deviceName: matterMeta.deviceName },
      () => buildESPRMNGMatterNodeDevices(matterMeta)
    ) ?? [];

  const services =
    failSafeBuild(
      MatterTransformErrorCodes.NODE_CONFIG_SERVICES_TRANSFORM_FAILURE,
      { deviceName: matterMeta.deviceName },
      () => buildESPRMNGMatterNodeServices(matterMeta)
    ) ?? [];

  if (devices.length === 0 && services.length === 0) {
    return undefined;
  }

  return {
    configVersion: "1.0",
    info: {
      name: matterMeta.deviceName ?? "Matter Device",
      type: "pure_matter",
      model: String(matterMeta.deviceType ?? ""),
      firmwareVersion: "",
    },
    devices,
    services,
  };
}

/** Builds Matter nodeConfig from API node details; returns `null` when not a Matter node. */
function mapMatterNodeData(
  nodeDetails: Record<string, unknown>
): ESPRMNGMatterNodeConfigShape | null | undefined {
  if (!isMatterNode(nodeDetails)) {
    logTransformError(MatterTransformErrorCodes.UNSUPPORTED_MATTER_NODE_DATA, {
      nodeId: nodeDetails.node_id ?? nodeDetails.id,
    });
    return null;
  }

  const matterMeta = extractMatterMetadata(nodeDetails);
  return buildNodeConfig(matterMeta);
}

export { buildNodeConfig, mapMatterNodeData };
