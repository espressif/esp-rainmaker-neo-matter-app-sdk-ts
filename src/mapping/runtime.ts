/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Loader and interpreter for the mapping's runtime JSON. The SDK bundles the
 * copy generated from mapping/lib (see mapping/SOURCE); a newer mapping may
 * also be supplied at run time (e.g. cloud-delivered) and is accepted when its
 * `requires` block names only primitives this build implements.
 */

import bundled from "./rmng_matter_mapping.runtime.json";
import { hsToXy, xyToHs } from "./color";
import { isScalarTransform, toMatter, toRmneo } from "./transforms";
import type {
  ConversionKind,
  MappingCapability,
  MappingComposite,
  MappingDeviceRule,
  MappingDeviceType,
  MappingEventCapability,
  MappingRequires,
  RuntimeMapping,
  TransformKind,
} from "./types";

export const RUNTIME_MAPPING_FORMAT = "rainmaker-neo-matter-mapping-runtime/1";

/** Primitives this build interprets. Extend together with transforms.ts / color.ts. */
export const SUPPORTED_TRANSFORMS: readonly TransformKind[] = [
  "identity",
  "linear",
  "kelvin_mireds",
  "enum_map",
  "scale",
  "string",
  "string_enum_map",
  "log10_scale",
  "device_enum",
];
export const SUPPORTED_CONVERSIONS: readonly ConversionKind[] = ["hsv_xy"];

export interface RequiresCheck {
  supported: boolean;
  missingTransforms: string[];
  missingConversions: string[];
}

/** Compare a mapping's `requires` with the primitives implemented here. */
export function checkRequires(requires: MappingRequires): RequiresCheck {
  const missingTransforms = requires.transforms.filter(
    (t) => !(SUPPORTED_TRANSFORMS as readonly string[]).includes(t)
  );
  const missingConversions = requires.conversions.filter(
    (c) => !(SUPPORTED_CONVERSIONS as readonly string[]).includes(c)
  );
  return {
    supported:
      missingTransforms.length === 0 && missingConversions.length === 0,
    missingTransforms,
    missingConversions,
  };
}

export class MappingFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MappingFormatError";
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === "string");
}

/**
 * Validate an untrusted runtime JSON document (format tag, top-level shape,
 * `requires` against this build) and return it typed. Throws
 * MappingFormatError; the message names what is missing so a caller can decide
 * to keep its previous mapping.
 */
export function parseRuntimeMapping(input: unknown): RuntimeMapping {
  if (!isRecord(input))
    throw new MappingFormatError("mapping is not an object");
  if (input.format !== RUNTIME_MAPPING_FORMAT) {
    throw new MappingFormatError(
      `unsupported mapping format ${String(input.format)}; expected ${RUNTIME_MAPPING_FORMAT}`
    );
  }
  if (typeof input.mapping_version !== "string") {
    throw new MappingFormatError("mapping_version missing");
  }
  for (const key of ["capabilities", "composites", "device_types"]) {
    if (!Array.isArray(input[key])) {
      throw new MappingFormatError(`${key} missing or not an array`);
    }
  }
  const requires = input.requires;
  if (
    !isRecord(requires) ||
    !isStringArray(requires.transforms) ||
    !isStringArray(requires.conversions)
  ) {
    throw new MappingFormatError("requires block missing or malformed");
  }
  const check = checkRequires({
    transforms: requires.transforms,
    conversions: requires.conversions,
  });
  if (!check.supported) {
    throw new MappingFormatError(
      `mapping ${input.mapping_version} needs unsupported primitives: ` +
        [...check.missingTransforms, ...check.missingConversions].join(", ")
    );
  }
  return input as unknown as RuntimeMapping;
}

let bundledMapping: RuntimeMapping | undefined;

/** The mapping generated into this SDK build (mapping/SOURCE records its origin). */
export function getBundledRuntimeMapping(): RuntimeMapping {
  if (!bundledMapping) bundledMapping = parseRuntimeMapping(bundled);
  return bundledMapping;
}

// lookups --------------------------------------------------------------------

/** The entry's identity: its explicit id (family variants), else its capability type. */
export function capabilityKey(cap: MappingCapability): string {
  return cap.id ?? cap.capability;
}

export function findCapability(
  mapping: RuntimeMapping,
  paramType: string
): MappingCapability | undefined {
  return mapping.capabilities.find((c) => c.capability === paramType);
}

/** Resolve a rule/composite reference: the entry whose key matches. */
export function findCapabilityByKey(
  mapping: RuntimeMapping,
  ref: string
): MappingCapability | undefined {
  return mapping.capabilities.find((c) => capabilityKey(c) === ref);
}

export function findEventCapability(
  mapping: RuntimeMapping,
  ref: string
): MappingEventCapability | undefined {
  return mapping.events?.find((e) => e.event === ref);
}

export function findCapabilityByAttribute(
  mapping: RuntimeMapping,
  cluster: number,
  attribute: number
): MappingCapability | undefined {
  return mapping.capabilities.find(
    (c) =>
      c.matter_match.cluster === cluster &&
      c.matter_match.attribute === attribute
  );
}

export function findComposite(
  mapping: RuntimeMapping,
  id: string
): MappingComposite | undefined {
  return mapping.composites.find((c) => c.id === id);
}

export function findDeviceType(
  mapping: RuntimeMapping,
  deviceType: string
): MappingDeviceType | undefined {
  return mapping.device_types.find((d) => d.device_type === deviceType);
}

/**
 * The lowering rule a set of params selects: the first rule (most specific
 * first) whose params are all present. Mirrors the firmware's table match.
 */
export function matchDeviceRule(
  deviceType: MappingDeviceType,
  paramTypes: readonly string[]
): MappingDeviceRule | undefined {
  // Rule references are entry keys (`esp.param.power@fan`); a config carries
  // param types, so the family suffix is stripped for the presence test.
  return deviceType.rules.find((r) =>
    (r.params ?? []).every((p) => paramTypes.includes(p.split("@")[0]))
  );
}

// value translation ----------------------------------------------------------

/** Translate a param value to the mapped attribute's value (scalar capabilities). */
export function capabilityToMatter(
  cap: MappingCapability,
  rmneoVal: number
): number {
  if (!isScalarTransform(cap.transform)) {
    throw new MappingFormatError(
      `${cap.capability}: string transform carries text, not a number`
    );
  }
  return toMatter(cap.transform, rmneoVal);
}

/** Translate an attribute value to the mapped param's value (scalar capabilities). */
export function capabilityToRmneo(
  cap: MappingCapability,
  matterVal: number
): number {
  if (!isScalarTransform(cap.transform)) {
    throw new MappingFormatError(
      `${cap.capability}: string transform carries text, not a number`
    );
  }
  return toRmneo(cap.transform, matterVal);
}

/** Param values (in `composite.params` order) -> attribute values (in `attributes` order). */
export function compositeToMatter(
  comp: MappingComposite,
  rmneoVals: readonly number[]
): number[] {
  switch (comp.conversion.type) {
    case "hsv_xy":
      return hsToXy(rmneoVals[0], rmneoVals[1]);
    default:
      throw new MappingFormatError(
        `unsupported conversion ${comp.conversion.type}`
      );
  }
}

/** Attribute values (in `attributes` order) -> param values (in `params` order). */
export function compositeToRmneo(
  comp: MappingComposite,
  matterVals: readonly number[]
): number[] {
  switch (comp.conversion.type) {
    case "hsv_xy":
      return xyToHs(matterVals[0], matterVals[1]);
    default:
      throw new MappingFormatError(
        `unsupported conversion ${comp.conversion.type}`
      );
  }
}
