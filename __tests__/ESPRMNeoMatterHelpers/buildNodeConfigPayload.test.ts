/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { buildMatterNodeConfigPayload } from "../../src/services/ESPRMNeoMatterHelpers/BuildNodeConfigPayload";

describe("[Unit Test]: buildMatterNodeConfigPayload", () => {
  test("compresses Android confirm-payload shape (cluster id arrays)", () => {
    const payload = buildMatterNodeConfigPayload({
      isRainmaker: false,
      deviceName: "Living Room Light",
      group_id: "grp-1",
      softwareVersionString: "1.0",
      endpoints: {
        "0x1": {
          deviceType: 269,
          clusters: { servers: [6, 8], clients: [] },
        },
      },
    });

    expect(payload).toEqual({
      data_model: "matter",
      info: {
        name: "Living Room Light",
        type: "pure_matter",
        fw_version: "1.0",
        model: "Matter",
      },
      endpoints: {
        "0x1": {
          dt: "0x010d",
          c: { s: { "0x6": {}, "0x8": {} } },
        },
      },
    });
  });

  test("compresses fixture map shape (clusters with attribute lists)", () => {
    const payload = buildMatterNodeConfigPayload({
      deviceName: "Accessory",
      endpoints: {
        "0x0": {
          clusters: { servers: { "0x1f": { attributes: ["0x0", "0x1"] } } },
        },
        "0x1": {
          deviceType: "0x0100",
          clusters: { servers: { "0x6": { attributes: [0] } } },
        },
      },
    });

    expect(payload.endpoints).toEqual({
      "0x0": { c: { s: { "0x1f": { a: ["0x0", "0x1"] } } } },
      "0x1": { dt: "0x0100", c: { s: { "0x6": { a: ["0x0"] } } } },
    });
  });

  test("info overrides win over metadata-derived defaults", () => {
    const payload = buildMatterNodeConfigPayload(
      { deviceName: "Meta Name", endpoints: {} },
      { name: "Override", fwVersion: "2.0", model: "M1", type: "matter" }
    );

    expect(payload.info).toEqual({
      name: "Override",
      type: "matter",
      fw_version: "2.0",
      model: "M1",
    });
  });

  test("tolerates missing endpoints and unparseable entries", () => {
    const payload = buildMatterNodeConfigPayload({
      deviceName: "Empty",
      endpoints: { garbage: null, "0x2": { clusters: { servers: "nope" } } },
    });

    expect(payload.data_model).toBe("matter");
    expect(payload.endpoints).toEqual({ "0x2": {} });
    expect(payload.info?.fw_version).toBe("unknown");
  });
});
