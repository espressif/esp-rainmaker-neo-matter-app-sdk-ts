/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Types for the RainMaker Neo <-> Matter mapping in its *runtime JSON* form
 * (format `rainmaker-neo-matter-mapping-runtime/1`, mapping 1.1). Everything
 * device-type specific is data here; only the enumerated primitives
 * (`MappingTransform["type"]`, `MappingComposite["conversion"]["type"]`) are
 * code — see transforms.ts and color.ts.
 */

/** One `rmng <-> matter` enum correspondence. */
export interface EnumPair {
  rmng: number;
  matter: number;
}

/** One mode-string <-> matter enum correspondence (string_enum_map). */
export interface StrEnumPair {
  rmng: string;
  matter: number;
}

export type MappingTransform =
  | { type: "identity" }
  | {
      type: "linear";
      in_min: number;
      in_max: number;
      out_min: number;
      out_max: number;
    }
  | { type: "kelvin_mireds" }
  | { type: "enum_map"; map: EnumPair[]; matter_aliases?: EnumPair[] }
  | { type: "scale"; factor: number }
  | { type: "string"; max_len: number }
  | {
      type: "string_enum_map";
      map: StrEnumPair[];
      matter_aliases?: StrEnumPair[];
      /** Reported for an unmapped device value; first map member otherwise. */
      fallback?: string;
    }
  | {
      /** rmng = 10^((matter - offset) / scale); read-only, float. */
      type: "log10_scale";
      scale: number;
      offset: number;
    }
  | {
      /** The value map is read off the device (`options_from` SupportedModes). */
      type: "device_enum";
    };

export type TransformKind = MappingTransform["type"];

/** Integer transform kinds (the to/from scalar helpers and golden vectors). */
export type ScalarTransform = Extract<
  MappingTransform,
  { type: "identity" | "linear" | "kelvin_mireds" | "enum_map" | "scale" }
>;

export interface MappingCommandArg {
  field: number;
  name: string;
  type: string;
  /**
   * Literal, `"$value"` (the transformed param value), or `"$value[i]"` (the
   * i-th attribute value a composite conversion produced).
   */
  value: number | string | boolean;
}

export interface MappingCommand {
  /** For commands selected by value (e.g. Off/On for a bool). */
  when?: number;
  command: number;
  name: string;
  args: MappingCommandArg[];
}

export interface MappingCommandSet {
  commands: MappingCommand[];
}

export interface MappingBounds {
  min: number;
  max: number;
  step?: number;
}

/**
 * One enumerated param value and the display text for it. `value` is the
 * *param's* own value (string, int or bool), never the Matter value behind it
 * — protocol numbering stays in the binding table.
 */
export interface ValueLabel {
  value: string | number | boolean;
  label: string;
}

/** Param defaults a raising engine uses when creating a derived param. */
export interface MappingDefaults {
  /** Default param id of a derived param (e.g. `Power`). */
  id?: string;
  data_type?: string;
  ui_type?: string;
  properties?: string[];
  bounds?: MappingBounds;
  /** The mode strings a string param accepts (string_enum_map vocabulary). */
  valid_strs?: string[];
  /**
   * Canonical unit token the mapping's transform lands the value in (e.g.
   * `celsius`, `lux`, `percent`) — a machine token, never a display symbol.
   */
  unit?: string;
  /**
   * Labels for an enumerable value set. Generalizes `valid_strs`, which stays
   * the compact spelling of the `value === label` case; `bounds` may coexist,
   * describing the numeric domain while these declare the labels.
   */
  valid_values?: ValueLabel[];
}

export interface MappingAttributeMatch {
  cluster: number;
  /** Required FeatureMap bits; absent or 0 = not feature-gated. */
  feature_map?: number;
  attribute: number;
  value_type: string;
  /** The attribute lives on endpoint 0 (e.g. BasicInformation.NodeLabel). */
  node_scoped?: boolean;
  /** Reports carrying this raw value are skipped (the attribute's null). */
  null_value?: number;
}

export interface MappingStartup {
  attribute: number;
  policy: string;
  min?: number;
  skip_on_software_update?: boolean;
}

export interface MappingBoundsFrom {
  min: number;
  max: number;
  value_type: string;
  invert?: boolean;
}

export interface MappingShadowAttribute {
  attribute: number;
  value_type: string;
}

/** The device attribute carrying {label, value} mode structs (device_enum). */
export interface MappingOptionsFrom {
  attribute: number;
  label_field: number;
  value_field: number;
}

export interface MappingCapability {
  /** RainMaker Neo standard param type, e.g. `esp.param.brightness`. */
  capability: string;
  /** Entry key for family variants (e.g. `esp.param.power@fan`); rule references name keys. */
  id?: string;
  matter_match: MappingAttributeMatch;
  transform: MappingTransform;
  write_as?: MappingCommandSet;
  seed_as?: MappingCommandSet;
  startup?: MappingStartup;
  bounds_from?: MappingBoundsFrom;
  options_from?: MappingOptionsFrom;
  shadow_attributes?: MappingShadowAttribute[];
  deferred_persistence?: boolean;
  /** Lowered only when a matched device-type rule lists the param. */
  rule_gated?: boolean;
  defaults?: MappingDefaults;
}

export interface MappingCompositeMatch {
  cluster: number;
  feature_map?: number;
  attributes: number[];
  value_types: string[];
}

export type ConversionKind = "hsv_xy";

/** N params <-> M attributes through an enumerated conversion. */
export interface MappingComposite {
  id: string;
  params: string[];
  matter_match: MappingCompositeMatch;
  /**
   * Typed to the conversions this build implements; `parseRuntimeMapping`
   * refuses a mapping whose `requires.conversions` names anything else, so an
   * unknown kind never reaches the interpreter.
   */
  conversion: { type: ConversionKind };
  /** Controller-side command form (e.g. MoveToColor); args may use `$value[i]`. */
  write_as?: MappingCommandSet;
  deferred_persistence?: boolean;
}

export interface MappingDeviceRule {
  /** Absent for event-only rules (a Generic Switch has no params). */
  params?: string[];
  optional_params?: string[];
  /** Event entry references (e.g. `esp.event.press`). */
  events?: string[];
  matter_device_type: number;
  matter_device_type_version: number;
  mandatory_clusters?: number[];
  /** Legacy device-type ids kept for raising; exempt from lowering-order checks. */
  raising_only?: boolean;
}

/** Identity synthesis for a derived device. */
export interface MappingDeviceDefaults {
  /** Default device id stem; the engine suffixes `-EP<n>`. */
  id: string;
  /** Param type of the primary param, if any. */
  primary?: string;
}

export interface MappingDeviceType {
  /** RainMaker Neo standard device type, e.g. `esp.device.lightbulb`. */
  device_type: string;
  defaults?: MappingDeviceDefaults;
  /** Most specific first; the first rule whose params are all present wins. */
  rules: MappingDeviceRule[];
}

/** A Matter cluster event -> a RainMaker event type (e.g. a switch press). */
export interface MappingEventCapability {
  /** RainMaker Neo standard event type, e.g. `esp.event.press`. */
  event: string;
  matter_match: {
    cluster: number;
    event: number;
    feature_map?: number;
  };
  defaults?: {
    id?: string;
    severity?: string;
  };
}

/** Primitives a runtime mapping needs its interpreter to implement. */
export interface MappingRequires {
  transforms: string[];
  conversions: string[];
}

export interface RuntimeMapping {
  format: string;
  source?: string;
  content_hash?: string;
  requires: MappingRequires;
  mapping_version: string;
  capabilities: MappingCapability[];
  composites: MappingComposite[];
  device_types: MappingDeviceType[];
  events?: MappingEventCapability[];
}
