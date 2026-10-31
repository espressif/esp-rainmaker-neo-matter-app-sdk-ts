/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Value and command translation over a binding table: what a controller does
 * at run time once a derived node's params are tied to Matter attributes.
 * Pure functions — the caller owns the Matter I/O.
 *
 * Direction names follow the mapping: `toMatter` = RainMaker Neo param value ->
 * Matter attribute value(s) / command; `toRmneo` = attribute report -> param
 * value(s).
 */

import type { RaisingBinding } from "./raise";
import {
  compositeToMatter,
  compositeToRmneo,
  capabilityToMatter,
  capabilityToRmneo,
} from "./runtime";
import {
  isFloatTransform,
  isScalarTransform,
  isStringModeTransform,
  strEnumToMatter,
  strEnumToRmneo,
  stringToMatter,
  toMatterFromFloat,
  toRmneoFloat,
} from "./transforms";
import type { MappingCommand, MappingCommandArg } from "./types";

export type ParamValue = number | boolean | string;

export interface AttributeWrite {
  endpointId: number;
  cluster: number;
  attribute: number;
  value: number | string;
}

export interface CommandArgValue {
  field: number;
  name: string;
  type: string;
  value: number | boolean | string;
}

export interface CommandInvoke {
  endpointId: number;
  cluster: number;
  command: number;
  name: string;
  args: CommandArgValue[];
}

export interface ParamUpdate {
  deviceId: string;
  paramId: string;
  paramType: string;
  value: ParamValue;
}

/** RainMaker Neo bool params map onto Matter bools / 0-1 numerics. */
function toNumber(value: ParamValue): number {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") return Number(value);
  return value;
}

/**
 * A scalar binding's param write value in the Matter domain: mode strings
 * through the device-read options (device_enum) or the string_enum_map, floats
 * through the float path, everything else through the integer transform.
 * Undefined = refused write (an unmapped mode string).
 */
function writeValueToMatter(
  binding: RaisingBinding,
  value: ParamValue
): number | undefined {
  const cap = binding.capability!;
  if (
    typeof value === "string" &&
    binding.options &&
    binding.options.length > 0
  ) {
    return binding.options.find((o) => o.label === value)?.value;
  }
  if (cap.transform.type === "string_enum_map") {
    return strEnumToMatter(String(value), cap.transform.map);
  }
  if (cap.transform.type === "device_enum") {
    return undefined; // device_enum without device-read options cannot write
  }
  if (isFloatTransform(cap.transform)) {
    return toMatterFromFloat(cap.transform, toNumber(value));
  }
  return isScalarTransform(cap.transform)
    ? capabilityToMatter(cap, toNumber(value))
    : undefined;
}

/**
 * Attribute value(s) a param write produces. A composite binding needs the
 * partner params' current values (e.g. saturation when hue changes): pass them
 * in `siblings` keyed by param type; a missing partner defaults to 0. An empty
 * result is a refused write (an unmapped mode string, a read-only transform).
 */
export function paramToAttributes(
  binding: RaisingBinding,
  value: ParamValue,
  siblings: Record<string, ParamValue> = {}
): AttributeWrite[] {
  if (binding.composite) {
    // Composite params are entry keys (`esp.param.hue`); strip any family
    // suffix before comparing to the binding's param type.
    const inputs = binding.composite.params.map((ref) => {
      const type = ref.split("@")[0];
      return type === binding.paramType
        ? toNumber(value)
        : toNumber(siblings[type] ?? 0);
    });
    const outs = compositeToMatter(binding.composite, inputs);
    return binding.composite.matter_match.attributes.map((attribute, i) => ({
      endpointId: binding.endpointId,
      cluster: binding.cluster,
      attribute,
      value: outs[i],
    }));
  }
  const cap = binding.capability!;
  if (cap.transform.type === "string") {
    return [
      {
        endpointId: binding.endpointId,
        cluster: binding.cluster,
        attribute: binding.attributes[0],
        value: stringToMatter(String(value), cap.transform.max_len),
      },
    ];
  }
  const matterValue = writeValueToMatter(binding, value);
  if (matterValue === undefined) return [];
  return [
    {
      endpointId: binding.endpointId,
      cluster: binding.cluster,
      attribute: binding.attributes[0],
      value: matterValue,
    },
  ];
}

const INDEXED_PLACEHOLDER = /^\$value\[(\d+)\]$/;

function resolveArg(
  arg: MappingCommandArg,
  matterValues: readonly number[]
): CommandArgValue {
  let value: number | boolean | string = arg.value;
  if (arg.value === "$value") {
    value = matterValues[0];
  } else if (typeof arg.value === "string") {
    const m = INDEXED_PLACEHOLDER.exec(arg.value);
    if (m) value = matterValues[Number(m[1])];
  }
  return { field: arg.field, name: arg.name, type: arg.type, value };
}

function selectCommand(
  commands: MappingCommand[],
  matterValue: number
): MappingCommand | undefined {
  const byWhen = commands.find(
    (c) => c.when !== undefined && Number(c.when) === matterValue
  );
  return byWhen ?? commands.find((c) => c.when === undefined);
}

/** What one param write translates to: attribute values, plus the command when the binding has a `write_as` form. */
export interface ParamWritePlan {
  writes: AttributeWrite[];
  command?: CommandInvoke;
}

/**
 * Translate a param write once and return both forms. `writes` are the
 * attribute values the write produces (the caller uses them to write, or to
 * seed its attribute cache when it invokes instead); `command` is the cluster
 * command to invoke when the capability or composite defines `write_as` —
 * Matter lights are driven by commands (MoveToLevelWithOnOff,
 * MoveToColorTemperature, MoveToColor), locks by LockDoor/UnlockDoor selected
 * on the translated value, and mode devices by ChangeToMode with the device's
 * own mode number. For a composite the conversion runs first and its outputs
 * feed `$value[i]`; `siblings` supplies the partner params' current values. An
 * empty `writes` with no `command` is a refused write (an unmapped mode
 * string).
 */
export function planParamWrite(
  binding: RaisingBinding,
  value: ParamValue,
  siblings: Record<string, ParamValue> = {}
): ParamWritePlan {
  const writes = paramToAttributes(binding, value, siblings);
  const writeAs = binding.composite
    ? binding.composite.write_as
    : binding.capability?.write_as;
  if (!writeAs || typeof writes[0]?.value !== "number") {
    // No command form (string capabilities, plain attributes): writes only.
    return { writes };
  }
  const matterValues = writes.map((w) => Number(w.value));
  const command = selectCommand(writeAs.commands, matterValues[0]);
  if (!command) return { writes };
  return {
    writes,
    command: {
      endpointId: binding.endpointId,
      cluster: binding.cluster,
      command: command.command,
      name: command.name,
      args: command.args.map((a) => resolveArg(a, matterValues)),
    },
  };
}

function toParamValue(binding: RaisingBinding, rmneoVal: number): ParamValue {
  const dataType = binding.capability?.defaults?.data_type;
  const valueType = binding.capability?.matter_match.value_type;
  if (dataType === "bool" || valueType === "bool") return rmneoVal !== 0;
  return rmneoVal;
}

/** Float params: the mapping declares data_type float (log10_scale always is). */
function isFloatParam(binding: RaisingBinding): boolean {
  const cap = binding.capability;
  if (!cap) return false;
  if (cap.transform.type === "log10_scale") return true;
  return (
    isFloatTransform(cap.transform) && cap.defaults?.data_type === "float"
  );
}

/**
 * Param update(s) an attribute report produces. Scalar bindings translate one
 * attribute; a composite binding needs the partner attribute's latest value
 * (`siblings` keyed by attribute id) and yields every param the composite
 * feeds — an XY report updates both hue and saturation. A report carrying the
 * attribute's `null_value` sentinel produces nothing (the device has no
 * value), as does an unmapped device_enum mode number.
 */
export function attributeToParams(
  bindings: RaisingBinding[],
  endpointId: number,
  cluster: number,
  attribute: number,
  value: unknown,
  siblings: Record<number, unknown> = {}
): ParamUpdate[] {
  const updates: ParamUpdate[] = [];
  const handledComposites = new Set<string>();
  for (const b of bindings) {
    if (
      b.endpointId !== endpointId ||
      b.cluster !== cluster ||
      !b.attributes.includes(attribute)
    ) {
      continue;
    }
    if (b.composite) {
      if (handledComposites.has(b.composite.id)) continue;
      handledComposites.add(b.composite.id);
      const inputs = b.composite.matter_match.attributes.map((a) =>
        a === attribute
          ? toNumber(value as ParamValue)
          : toNumber((siblings[a] as ParamValue) ?? 0)
      );
      const outs = compositeToRmneo(b.composite, inputs);
      b.composite.params.forEach((ref, i) => {
        const type = ref.split("@")[0];
        const target = bindings.find(
          (x) =>
            x.deviceId === b.deviceId &&
            x.paramType === type &&
            x.composite?.id === b.composite!.id
        );
        if (target) {
          updates.push({
            deviceId: target.deviceId,
            paramId: target.paramId,
            paramType: type,
            value: outs[i],
          });
        }
      });
      continue;
    }
    const cap = b.capability!;
    if (cap.transform.type === "string") {
      updates.push({
        deviceId: b.deviceId,
        paramId: b.paramId,
        paramType: b.paramType,
        value: String(value),
      });
      continue;
    }
    const matterValue = toNumber(value as ParamValue);
    // The attribute's null sentinel: the device has no value; report nothing.
    if (
      cap.matter_match.null_value !== undefined &&
      matterValue === cap.matter_match.null_value
    ) {
      continue;
    }
    if (isStringModeTransform(cap.transform)) {
      let mode: string | undefined;
      if (b.options && b.options.length > 0) {
        mode = b.options.find((o) => o.value === matterValue)?.label;
      } else if (cap.transform.type === "string_enum_map") {
        mode = strEnumToRmneo(
          matterValue,
          cap.transform.map,
          cap.transform.matter_aliases,
          cap.transform.fallback
        );
      }
      if (mode !== undefined) {
        updates.push({
          deviceId: b.deviceId,
          paramId: b.paramId,
          paramType: b.paramType,
          value: mode,
        });
      }
      continue;
    }
    if (isFloatParam(b)) {
      updates.push({
        deviceId: b.deviceId,
        paramId: b.paramId,
        paramType: b.paramType,
        value: toRmneoFloat(cap.transform, matterValue),
      });
      continue;
    }
    const rmneo = capabilityToRmneo(cap, matterValue);
    updates.push({
      deviceId: b.deviceId,
      paramId: b.paramId,
      paramType: b.paramType,
      value: toParamValue(b, rmneo),
    });
  }
  return updates;
}

/** The distinct (endpoint, cluster, attribute) paths a binding table needs subscribed. */
export function subscriptionPaths(
  bindings: RaisingBinding[]
): { endpointId: number; cluster: number; attribute: number }[] {
  const seen = new Set<string>();
  const out: { endpointId: number; cluster: number; attribute: number }[] = [];
  for (const b of bindings) {
    for (const attribute of b.attributes) {
      const key = `${b.endpointId}/${b.cluster}/${attribute}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ endpointId: b.endpointId, cluster: b.cluster, attribute });
    }
  }
  return out;
}
