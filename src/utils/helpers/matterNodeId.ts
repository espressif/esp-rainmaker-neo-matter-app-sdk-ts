/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

const MATTER_NODE_ID_HEX_LENGTH = 16;
const HEX_RE = /^[0-9a-fA-F]+$/;

/** Mirrors backend MatterNodeIDFromThingName derivation for RMNeo node ids. */
export function deriveMatterNodeIdFromThingName(thingName: string): string {
  if (!thingName) {
    return "";
  }
  if (
    thingName.length === MATTER_NODE_ID_HEX_LENGTH &&
    HEX_RE.test(thingName)
  ) {
    return thingName.toUpperCase();
  }
  let hexStr = "";
  for (let i = 0; i < thingName.length; i++) {
    hexStr += thingName.charCodeAt(i).toString(16).padStart(2, "0");
  }
  if (hexStr.length < MATTER_NODE_ID_HEX_LENGTH) {
    hexStr = hexStr.padEnd(MATTER_NODE_ID_HEX_LENGTH, "0");
  } else if (hexStr.length > MATTER_NODE_ID_HEX_LENGTH) {
    hexStr = hexStr.slice(0, MATTER_NODE_ID_HEX_LENGTH);
  }
  return hexStr.toUpperCase();
}
