/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import {
  clearClusterConfig,
  setClusterConfig,
} from "../../src/config/clusterRegistry";
import type { ClusterConfigMap } from "../../src/config/cluster.types";
import { ESPRMNeoMatterNodeType } from "../../src/utils/constants";

const STUB_REGISTRY: ClusterConfigMap = {
  "0x6": {
    clusterId: 6,
    name: "OnOff",
    params: [
      {
        name: "Power",
        type: "esp.param.power",
        valueAttribute: 0,
        optionsAttribute: -1,
        uiType: "esp.ui.toggle",
        dataType: "bool",
        writeAsCommand: true,
        resolver: {
          decodeOptions: () => [],
          decodeValue: (raw) => String(raw),
          encodeValue: (ui) => (ui === "true" ? 1 : 0),
        },
      },
    ],
  },
};

const CTX = {
  nodeId: "A1B2C3D4E5F60718",
  groupId: "grp-1",
  fabricId: "fab-1",
  nodeType: ESPRMNeoMatterNodeType.pureMatter,
};

describe("[Unit Test]: ESPRMNeoMatterNode build", () => {
  beforeEach(() => setClusterConfig(STUB_REGISTRY));
  afterEach(() => clearClusterConfig());

  test("fromNodeConfig compiles devices/params through the cluster registry", () => {
    const node = ESPRMNeoMatterNode.fromNodeConfig(
      {
        data_model: "matter",
        info: { name: "Living Room Light", fw_version: "1.0" },
        endpoints: {
          "0x0": { c: { s: { "0x1f": {} } } },
          "0x1": {
            dt: "0x010d",
            c: { s: { "0x6": { a: ["0x0"] }, "0x54": {} } },
          },
        },
      },
      CTX
    );

    expect(node.isMatter).toBe(true);
    expect(node.nodeType).toBe(ESPRMNeoMatterNodeType.pureMatter);
    expect(node.matterNodeId).toBe("A1B2C3D4E5F60718");
    expect(node.transportOrder).toEqual(["matter_local"]);
    expect(node.availableTransports).toEqual({});
    expect(node.subscriptionConfig?.channelOrder).toEqual(["matter"]);

    // Endpoint 0 → hidden metadata service, endpoint 1 → device.
    expect(node.devices).toHaveLength(1);
    const device = node.devices[0];
    expect(device.name).toBe("0x1");
    expect(device.displayName).toBe("Living Room Light");
    expect(device.type).toBe("matter:269");
    expect(node.services.map((s) => s.type)).toContain("matter.metadata");

    // Registered cluster 0x6 → semantic Power param; unregistered 0x54 → raw hidden param.
    // `type` is derived from the cluster, not taken from the registry def: the
    // registry's `type` is a value kind ("bool"/"int"), which the card cannot match.
    const power = device.params.find((p) => p.id === "Power");
    expect(power?.uiType).toBe("esp.ui.toggle");
    expect(power?.type).toBe("server:0x6");
    expect(device.primaryParam?.id).toBe("Power");
    const raw = device.params.find((p) => p.id === "server:0x54");
    expect(raw).toBeDefined();
    expect(raw?.uiType).toBeUndefined();

    // Matter addressing mirrored onto param instances + index.
    const decorated = power as unknown as Record<string, unknown>;
    expect(decorated.clusterId).toBe(6);
    expect(decorated.endpointId).toBe(1);
    // Command-written param: no attributeId on the instance (classic parity)…
    expect(decorated.matterAttributeId).toBeUndefined();
    // …but the transport index keeps the read attribute.
    expect(node.getParamAddress("0x1", "Power")?.valueAttribute).toBe(0);
    expect(node.getParamAddress("0x1", "Power")?.writeAsCommand).toBe(true);
  });

  test("fromMatterMetadata handles Android confirm-payload shape", () => {
    const node = ESPRMNeoMatterNode.fromMatterMetadata(
      {
        isRainmaker: false,
        deviceName: "My Lamp",
        endpoints: {
          "0x1": { deviceType: 269, clusters: { servers: [6], clients: [] } },
          "0x2": { deviceType: 266, clusters: { servers: [6] } },
        },
      },
      CTX
    );

    expect(node.devices).toHaveLength(2);
    expect(node.devices[0].displayName).toBe("My Lamp");
    expect(node.devices[1].displayName).toBe("Endpoint 0x2");
    expect(node.matterMetadata?.deviceName).toBe("My Lamp");
  });

  test("empty metadata yields an identity-only node (never throws)", () => {
    const node = ESPRMNeoMatterNode.fromMatterMetadata({}, CTX);
    expect(node.devices).toHaveLength(0);
    expect(node.nodeId).toBe(CTX.nodeId);
    expect(node.isMatter).toBe(true);
  });

  test("ColorControl params are gated on advertised attributes", () => {
    setClusterConfig({
      ...STUB_REGISTRY,
      "0x300": {
        clusterId: 768,
        name: "ColorControl",
        params: [
          {
            name: "Hue",
            type: "esp.param.hue",
            valueAttribute: 0,
            optionsAttribute: -1,
            uiType: "esp.ui.hue-slider",
            dataType: "int",
            matterCommandId: 0,
            xyColorComponent: "hue",
            resolver: {
              decodeOptions: () => [],
              decodeValue: (raw) => String(raw),
              encodeValue: () => null,
            },
          },
          {
            name: "Saturation",
            type: "esp.param.saturation",
            valueAttribute: 1,
            optionsAttribute: -1,
            uiType: "esp.ui.slider",
            dataType: "int",
            matterCommandId: 3,
            xyColorComponent: "saturation",
            resolver: {
              decodeOptions: () => [],
              decodeValue: (raw) => String(raw),
              encodeValue: () => null,
            },
          },
          {
            name: "CCT",
            type: "esp.param.cct",
            valueAttribute: 7,
            optionsAttribute: -1,
            uiType: "esp.ui.cct-slider",
            dataType: "int",
            matterCommandId: 10,
            resolver: {
              decodeOptions: () => [],
              decodeValue: (raw) => String(raw),
              encodeValue: () => null,
            },
          },
        ],
      },
    });

    // XY + CCT light: ColorControl advertises 0x3/0x4/0x7 but NOT hue/sat —
    // Hue/Saturation compile XY-backed (CurrentX/CurrentY + MoveToColor)
    // instead of being dropped; CCT keeps its attribute backing.
    const gated = ESPRMNeoMatterNode.fromNodeConfig(
      {
        data_model: "matter",
        endpoints: {
          "0x1": {
            dt: "0x010d",
            c: {
              s: {
                "0x6": { a: ["0x0"] },
                "0x300": { a: ["0x3", "0x4", "0x7"] },
              },
            },
          },
        },
      },
      CTX
    );
    const gatedIds = gated.devices[0].params.map((p) => p.id);
    expect(gatedIds).toContain("CCT");
    expect(gatedIds).toContain("Hue");
    expect(gatedIds).toContain("Saturation");
    const xyHue = gated.getParamAddress("0x1", "Hue");
    expect(xyHue?.xyColorComponent).toBe("hue");
    expect(xyHue?.valueAttribute).toBeUndefined();
    expect(xyHue?.attributeId).toBeUndefined();
    expect(xyHue?.resolver).toBeUndefined();
    expect(xyHue?.commandId).toBeUndefined();
    expect(gated.getParamAddress("0x1", "Saturation")?.xyColorComponent).toBe(
      "saturation"
    );
    // CCT stays a normal registry param.
    expect(gated.getParamAddress("0x1", "CCT")?.valueAttribute).toBe(7);
    expect(
      gated.getParamAddress("0x1", "CCT")?.xyColorComponent
    ).toBeUndefined();

    // Mixed HS+XY firmware keeps the HS backing — no XY fallback.
    const mixed = ESPRMNeoMatterNode.fromNodeConfig(
      {
        data_model: "matter",
        endpoints: {
          "0x1": {
            dt: "0x010d",
            c: { s: { "0x300": { a: ["0x0", "0x1", "0x3", "0x4"] } } },
          },
        },
      },
      CTX
    );
    expect(mixed.getParamAddress("0x1", "Hue")?.valueAttribute).toBe(0);
    expect(
      mixed.getParamAddress("0x1", "Hue")?.xyColorComponent
    ).toBeUndefined();

    // No attribute list → fail open (all params), matching classic behavior.
    const open = ESPRMNeoMatterNode.fromNodeConfig(
      {
        data_model: "matter",
        endpoints: {
          "0x1": { dt: "0x010d", c: { s: { "0x300": {} } } },
        },
      },
      CTX
    );
    const openIds = open.devices[0].params.map((p) => p.id);
    expect(openIds).toEqual(
      expect.arrayContaining(["Hue", "Saturation", "CCT"])
    );
  });
});
