/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFileSync } from "fs";
import { join } from "path";
import type { MappingRequires, MappingTransform } from "../../src/mapping";

/** Golden vectors emitted by the mapping repo's generator from its Python reference. */
export interface GoldenVectors {
  mapping_version: string;
  generator: string;
  semantics: string;
  requires: MappingRequires;
  transforms: {
    /** The entry key: the capability type, or `<type>@<family>` for variants. */
    capability: string;
    transform: MappingTransform;
    /** string_enum_map pairs carry mode strings; null = refused write. */
    to_matter?: [number | string, number | null][];
    to_rmng?: [number, number | string][];
    /** Float read path (log10_scale). */
    to_rmng_float?: [number, number][];
  }[];
  composites: {
    id: string;
    conversion: string;
    params: string[];
    attributes: string[];
    to_matter: [number[], number[]][];
    to_rmng: [number[], number[]][];
  }[];
}

export const MAPPING_DIR = join(__dirname, "..", "..", "mapping");

export function loadJson<T>(relPath: string): T {
  return JSON.parse(readFileSync(join(MAPPING_DIR, relPath), "utf8")) as T;
}

export function loadVectors(): GoldenVectors {
  return loadJson<GoldenVectors>("vectors/rmng_matter_mapping.vectors.json");
}
