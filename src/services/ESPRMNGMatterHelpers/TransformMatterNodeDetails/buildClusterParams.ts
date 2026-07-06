/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGDeviceParamInterface } from "@espressif/rmng-base-sdk";
import {
  MATTER_PARAM_VALUE_UNKNOWN,
  type ClusterParamOption,
  type ClusterParamDefinition,
} from "../../../config/cluster.types";
import { getClusterRegistryEntry } from "../../../config/clusterRegistry";
import type { MatterMappedParamFields } from "./MatterParamCommon";
import { MatterClusterSide, MatterParamProperty } from "../../../utils/constants";
import { clusterType } from "./MatterParamCommon";

function resolveParamProperties(
  paramDef: ClusterParamDefinition,
  clusterSide: MatterClusterSide
): string[] {
  if (paramDef.properties?.length) {
    return [...paramDef.properties];
  }

  return clusterSide === MatterClusterSide.SERVER
    ? [MatterParamProperty.READ, MatterParamProperty.WRITE]
    : [MatterParamProperty.READ];
}

function shouldDefaultToFirstOption(
  paramDef: ClusterParamDefinition,
  value: string
): boolean {
  if (value !== MATTER_PARAM_VALUE_UNKNOWN && value !== "") {
    return false;
  }

  if (paramDef.type === "command" || paramDef.type === "int") {
    return false;
  }

  return (
    paramDef.type === "enum" &&
    paramDef.optionsAttribute !== paramDef.valueAttribute
  );
}

function resolveMatterAttributeId(
  paramDef: ClusterParamDefinition
): number | undefined {
  if (paramDef.writeAsCommand || paramDef.matterCommandId !== undefined) {
    return undefined;
  }

  return paramDef.valueAttribute;
}

export interface ClusterParamConfig {
  validStrings: string[];
  labels: Record<string, string>;
  rawModes: Record<string, number>;
}

function buildClusterParamConfig(
  options: ClusterParamOption[]
): ClusterParamConfig {
  return {
    validStrings: options.map((option) => option.value),
    labels: Object.fromEntries(
      options.map((option) => [option.value, option.label])
    ),
    rawModes: Object.fromEntries(
      options.map((option) => [option.value, option.rawMode])
    ),
  };
}

export type CompiledClusterParam = ESPRMNGDeviceParamInterface &
  MatterMappedParamFields &
  Partial<ClusterParamConfig> & {
    labels?: Record<string, string>;
    rawModes?: Record<string, number>;
    resolver?: ClusterParamDefinition["resolver"];
  };

export function buildClusterParams(
  clusterId: number,
  clusterSide: MatterClusterSide,
  endpointId: number,
  deviceName: string,
  availableAttributeIds?: number[]
): CompiledClusterParam[] {
  const registry = getClusterRegistryEntry(clusterId);
  if (!registry) {
    return [];
  }

  // Gate attribute-backed params against what the device actually advertises.
  // e.g. a Color Control (0x300) light that exposes ColorTemperatureMireds (0x7)
  // but not CurrentHue (0x0)/CurrentSaturation (0x1) keeps CCT and drops Hue.
  // Command/action params have no readable backing attribute and are never
  // gated; gating is skipped entirely when the attribute list is unknown.
  const gateByAttribute =
    Array.isArray(availableAttributeIds) && availableAttributeIds.length > 0;
  const isParamSupported = (paramDef: ClusterParamDefinition): boolean => {
    if (!gateByAttribute) return true;
    if (paramDef.type === "command") return true;
    if (typeof paramDef.valueAttribute !== "number") return true;
    return availableAttributeIds!.includes(paramDef.valueAttribute);
  };

  return registry.params.filter(isParamSupported).map((paramDef) => {
    let options = paramDef.resolver.decodeOptions(undefined);
    if (options.length === 0) {
      options = registry.defaultOptions ?? [];
    }
    const paramConfig = buildClusterParamConfig(options);
    let value = paramDef.resolver.decodeValue(undefined, paramConfig.rawModes);
    if (shouldDefaultToFirstOption(paramDef, value) && options.length > 0) {
      value = options[0].value;
    }

    return {
      clusterSide,
      deviceName,
      id: paramDef.name,
      type: clusterType(clusterId, clusterSide),
      uiType: paramDef.uiType,
      dataType: paramDef.dataType,
      properties: resolveParamProperties(paramDef, clusterSide),
      deviceId: deviceName,
      value,
      validStrings: paramConfig.validStrings.length
        ? paramConfig.validStrings
        : undefined,
      labels: paramConfig.labels,
      rawModes: paramConfig.rawModes,
      bounds: {
        ...paramConfig,
        ...(paramDef.meta ?? {}),
      },
      clusterId,
      endpointId,
      clusterType: clusterSide,
      matterAttributeId: resolveMatterAttributeId(paramDef),
      writeAsCommand: paramDef.writeAsCommand,
      matterCommandId: paramDef.matterCommandId,
      resolver: paramDef.resolver,
    };
  });
}

export type { ClusterParamOption };
