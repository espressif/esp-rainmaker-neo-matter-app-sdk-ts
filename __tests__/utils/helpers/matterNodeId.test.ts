/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { deriveMatterNodeIdFromThingName } from "../../../src/utils/helpers/matterNodeId";

describe("[Unit Test]: matterNodeId", () => {
  test("deriveMatterNodeIdFromThingName returns 16-char hex for thing names", () => {
    const derived = deriveMatterNodeIdFromThingName("thing-1");
    expect(derived).toHaveLength(16);
    expect(derived).toMatch(/^[0-9A-F]+$/);
  });

  test("deriveMatterNodeIdFromThingName uppercases valid 16-char hex ids", () => {
    expect(deriveMatterNodeIdFromThingName("0123456789abcdef")).toBe(
      "0123456789ABCDEF"
    );
  });

  test("deriveMatterNodeIdFromThingName returns empty string for empty input", () => {
    expect(deriveMatterNodeIdFromThingName("")).toBe("");
  });
});
