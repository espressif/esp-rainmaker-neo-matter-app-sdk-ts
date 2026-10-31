/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Public surface of the mapping module (re-exported from the SDK barrel).
 * Curated: the integer-arithmetic helpers and per-transform functions in
 * transforms.ts are implementation detail of `toMatter` / `toRmneo` and stay
 * internal so they can change without an API break.
 */

export * from "./types";
export {
  isScalarTransform,
  stringToMatter,
  toMatter,
  toRmneo,
} from "./transforms";
export { hsToXy, xyToHs, BLACK_FALLBACK_XY } from "./color";
export {
  RUNTIME_MAPPING_FORMAT,
  SUPPORTED_CONVERSIONS,
  SUPPORTED_TRANSFORMS,
  MappingFormatError,
  checkRequires,
  parseRuntimeMapping,
  getBundledRuntimeMapping,
  findCapability,
  findCapabilityByAttribute,
  findComposite,
  findDeviceType,
  matchDeviceRule,
  capabilityToMatter,
  capabilityToRmneo,
  compositeToMatter,
  compositeToRmneo,
  type RequiresCheck,
} from "./runtime";
export {
  GENERIC_DEVICE_TYPE,
  clusterSupports,
  raiseNodeConfig,
  raisingInputFromEndpointTree,
  endpointFromDeviceId,
  bindingsFromDerivedConfig,
  type RaisingCluster,
  type RaisingEndpoint,
  type RaisingNodeInfo,
  type RaisingInput,
  type RaisingMatchLevel,
  type DerivedParam,
  type DerivedDevice,
  type DerivedOrigin,
  type DerivedNodeInfo,
  type DerivedNodeConfig,
  type RaisingBinding,
  type RaisingUnmapped,
  type RaisingResult,
  type RaisingOptions,
  type DeviceTypeMatch,
} from "./raise";
export {
  paramToAttributes,
  planParamWrite,
  attributeToParams,
  subscriptionPaths,
  type ParamValue,
  type AttributeWrite,
  type CommandArgValue,
  type CommandInvoke,
  type ParamUpdate,
  type ParamWritePlan,
} from "./bindings";
