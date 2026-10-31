/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GENERIC_DEVICE_TYPE,
  attributeToParams,
  bindingsFromDerivedConfig,
  clusterSupports,
  endpointFromDeviceId,
  getBundledRuntimeMapping,
  paramToAttributes,
  planParamWrite,
  raiseNodeConfig,
  raisingInputFromEndpointTree,
  RUNTIME_MAPPING_FORMAT,
  type RaisingEndpoint,
  type RaisingInput,
  type RuntimeMapping,
  type ValueLabel,
} from "../../src/mapping";

const ON_OFF = 0x0006;
const LEVEL = 0x0008;
const COLOR = 0x0300;
const IDENTIFY = 0x0003;
const GROUPS = 0x0004;
const BASIC_INFO = 0x0028;
const DESCRIPTOR = 0x001d;
const OCCUPANCY = 0x0406;

const FEAT_HS = 1 << 0;
const FEAT_XY = 1 << 3;
const FEAT_CT = 1 << 4;

const CCT_ATTRS = [0x0007, 0x0008, 0x400a, 0x400b, 0x400c, 0x400d];
const HS_ATTRS = [0x0000, 0x0001];
const XY_ATTRS = [0x0003, 0x0004];

const root: RaisingEndpoint = {
  endpointId: 0,
  deviceTypes: [],
  servers: { [DESCRIPTOR]: {}, [BASIC_INFO]: {} },
};

function cctBulb(endpointId = 1): RaisingEndpoint {
  return {
    endpointId,
    deviceTypes: [0x010c],
    servers: {
      [IDENTIFY]: {},
      [GROUPS]: {},
      [ON_OFF]: {},
      [LEVEL]: {},
      [COLOR]: {
        attributes: [...CCT_ATTRS, 0x0008, 0x4001],
        values: { 0x400b: 153, 0x400c: 500 },
      },
    },
  };
}

const paramIds = (r: ReturnType<typeof raiseNodeConfig>, i = 0) =>
  r.config.devices[i].params.map((p) => p.id);

describe("[Unit Test]: raising engine — device-type matches", () => {
  test("CCT bulb (spec §5.4): Light-EP1 with Power/Brightness/CCT, bounds from the device", () => {
    const { config, bindings, unmapped } = raiseNodeConfig({
      endpoints: [cctBulb()],
      info: { name: "Kitchen Bulb", model: "ACME-CT-1" },
    });
    expect(config).toEqual({
      data_model: "default",
      origin: { type: "derived", source: "matter", mapping_version: "1.2" },
      info: { name: "Kitchen Bulb", model: "ACME-CT-1" },
      devices: [
        {
          id: "Light-EP1",
          type: "esp.device.lightbulb",
          primary: "Power",
          params: [
            {
              id: "Power",
              type: "esp.param.power",
              data_type: "bool",
              properties: ["read", "write"],
              ui_type: "esp.ui.toggle",
            },
            {
              id: "Brightness",
              type: "esp.param.brightness",
              data_type: "int",
              properties: ["read", "write"],
              ui_type: "esp.ui.slider",
              bounds: { min: 0, max: 100, step: 1 },
              unit: "percent",
            },
            {
              id: "CCT",
              type: "esp.param.cct",
              data_type: "int",
              properties: ["read", "write"],
              ui_type: "esp.ui.slider",
              // ColorTempPhysicalMin/MaxMireds 153..500 -> kelvin, step from defaults
              bounds: { min: 2000, max: 6536, step: 100 },
              unit: "kelvin",
            },
          ],
        },
      ],
      services: [],
    });
    expect(
      bindings.map((b) => [b.paramId, b.cluster, b.attributes, b.matchLevel])
    ).toEqual([
      ["Power", ON_OFF, [0], "device_type"],
      ["Brightness", LEVEL, [0], "device_type"],
      ["CCT", COLOR, [7], "device_type"],
    ]);
    expect(bindings.every((b) => b.matterDeviceType === 0x010c)).toBe(true);
    // Identify is curated out by default; Groups has no vocabulary.
    expect(unmapped).toEqual([{ endpointId: 1, clusters: [IDENTIFY, GROUPS] }]);
  });

  test("CCT bounds fall back to mapping defaults without device values", () => {
    const ep = cctBulb();
    delete ep.servers[COLOR].values;
    const r = raiseNodeConfig({ endpoints: [ep] });
    expect(
      r.config.devices[0].params.find((p) => p.id === "CCT")?.bounds
    ).toEqual({
      min: 2700,
      max: 6500,
      step: 100,
    });
  });

  test("extended color light with HS+XY+CT: hue/saturation are scalar bindings, light mode optional param", () => {
    const r = raiseNodeConfig({
      endpoints: [
        {
          endpointId: 1,
          deviceTypes: [0x010d],
          servers: {
            [ON_OFF]: {},
            [LEVEL]: {},
            [COLOR]: { featureMap: FEAT_HS | FEAT_XY | FEAT_CT },
          },
        },
      ],
    });
    expect(paramIds(r)).toEqual([
      "Power",
      "Brightness",
      "Hue",
      "Saturation",
      "CCT",
      "Light Mode",
    ]);
    const hue = r.bindings.find((b) => b.paramId === "Hue")!;
    expect(hue.capability?.capability).toBe("esp.param.hue");
    expect(hue.composite).toBeUndefined();
    expect(hue.attributes).toEqual([0]);
    expect(
      r.config.devices[0].params.find((p) => p.id === "Hue")?.bounds
    ).toEqual({
      min: 0,
      max: 360,
      step: 1,
    });
    expect(
      r.config.devices[0].params.find((p) => p.id === "Light Mode")?.ui_type
    ).toBe("esp.ui.dropdown");
  });

  test("XY-only color light: hue/saturation reached through the hsv_xy composite", () => {
    const r = raiseNodeConfig({
      endpoints: [
        {
          endpointId: 1,
          deviceTypes: [0x010d],
          servers: {
            [ON_OFF]: {},
            [LEVEL]: {},
            [COLOR]: { featureMap: FEAT_XY | FEAT_CT },
          },
        },
      ],
    });
    expect(paramIds(r)).toEqual([
      "Power",
      "Brightness",
      "CCT",
      "Light Mode",
      "Hue",
      "Saturation",
    ]);
    const hue = r.bindings.find((b) => b.paramId === "Hue")!;
    expect(hue.composite?.id).toBe("xy_from_hs");
    expect(hue.capability).toBeUndefined();
    expect(hue.attributes).toEqual(XY_ATTRS);
  });

  test("feature-gated capabilities need evidence: bare ColorControl yields no CCT", () => {
    const r = raiseNodeConfig({
      endpoints: [
        {
          endpointId: 1,
          deviceTypes: [0x010c],
          servers: { [ON_OFF]: {}, [LEVEL]: {}, [COLOR]: {} },
        },
      ],
    });
    expect(paramIds(r)).toEqual(["Power", "Brightness"]);
    expect(r.unmapped).toEqual([{ endpointId: 1, clusters: [COLOR] }]);
  });

  test("attribute lists decide features when FeatureMap is unknown", () => {
    const withHs = { attributes: [...CCT_ATTRS, ...HS_ATTRS] };
    expect(clusterSupports(withHs, FEAT_HS, [0])).toBe(true);
    expect(clusterSupports(withHs, FEAT_XY, XY_ATTRS)).toBe(false);
    expect(clusterSupports({ featureMap: FEAT_CT }, FEAT_CT, [7])).toBe(true);
    expect(clusterSupports({ featureMap: FEAT_CT }, FEAT_HS, [0])).toBe(false);
    expect(clusterSupports({}, 0, [0])).toBe(true);
    expect(clusterSupports({ attributes: [0x4003] }, 0, [0])).toBe(false);
  });

  test("includeIdentify raises the write-only Identify param", () => {
    const r = raiseNodeConfig({ endpoints: [cctBulb()] }, undefined, {
      includeIdentify: true,
    });
    expect(r.config.devices[0].params.find((p) => p.id === "Identify")).toEqual(
      {
        id: "Identify",
        type: "esp.param.identify",
        data_type: "int",
        properties: ["write"],
      }
    );
  });
});

describe("[Unit Test]: raising engine — cluster-level floor and node shape", () => {
  test("unknown device type still yields params on a generic device", () => {
    const r = raiseNodeConfig({
      endpoints: [
        root,
        // 0xfff1 is in no mapping rule (0x010b became esp.device.plug in 1.1)
        {
          endpointId: 1,
          deviceTypes: [0xfff1],
          servers: { [ON_OFF]: {}, [LEVEL]: {} },
        },
      ],
    });
    const device = r.config.devices[0];
    expect(device.id).toBe("Device-EP1");
    expect(device.type).toBe(GENERIC_DEVICE_TYPE);
    expect(device.primary).toBeUndefined();
    expect(paramIds(r)).toEqual(["Power", "Brightness", "Name"]);
    expect(
      r.bindings
        .filter((b) => b.endpointId === 1)
        .every((b) => b.matchLevel === "cluster")
    ).toBe(true);
    // rule-gated vocabulary (hue/saturation/light mode) never fires at cluster level
    expect(paramIds(r)).not.toContain("Hue");
  });

  test("single mapped device gets the node-scoped Name param from BasicInformation", () => {
    const r = raiseNodeConfig({ endpoints: [root, cctBulb()] });
    expect(paramIds(r)).toEqual(["Power", "Brightness", "CCT", "Name"]);
    const name = r.bindings.find((b) => b.paramId === "Name")!;
    expect(name.endpointId).toBe(0);
    expect(name.cluster).toBe(BASIC_INFO);
    expect(name.attributes).toEqual([5]);
    expect(
      r.config.devices[0].params.find((p) => p.id === "Name")?.data_type
    ).toBe("string");
  });

  test("multi-device node: per-endpoint ids, ascending order, no node-scoped Name", () => {
    const r = raiseNodeConfig({
      endpoints: [
        {
          endpointId: 2,
          deviceTypes: [0x0101],
          servers: { [ON_OFF]: {}, [LEVEL]: {} },
        },
        root,
        { endpointId: 1, deviceTypes: [0x0100], servers: { [ON_OFF]: {} } },
      ],
    });
    expect(r.config.devices.map((d) => d.id)).toEqual([
      "Light-EP1",
      "Light-EP2",
    ]);
    expect(paramIds(r, 0)).toEqual(["Power"]);
    expect(paramIds(r, 1)).toEqual(["Power", "Brightness"]);
    expect(r.bindings.map((b) => b.matterDeviceType)).toEqual([
      0x0100, 0x0101, 0x0101,
    ]);
  });

  test("an endpoint with no mapped vocabulary yields no device but is reported", () => {
    // A vendor cluster on an unknown device type (0x0107 occupancy became
    // vocabulary in mapping 1.1, so it no longer serves as the unmapped case).
    const VENDOR = 0xfc01;
    const r = raiseNodeConfig({
      endpoints: [
        { endpointId: 1, deviceTypes: [0xfff2], servers: { [VENDOR]: {} } },
      ],
    });
    expect(r.config.devices).toEqual([]);
    expect(r.unmapped).toEqual([{ endpointId: 1, clusters: [VENDOR] }]);
  });

  test("an occupancy sensor raises its bool param (1.1 vocabulary)", () => {
    const r = raiseNodeConfig({
      endpoints: [
        {
          endpointId: 1,
          deviceTypes: [0x0107],
          servers: { [OCCUPANCY]: { attributes: [0] } },
        },
      ],
    });
    expect(r.config.devices[0]).toMatchObject({
      id: "Occupancy-EP1",
      type: "esp.device.occupancy-sensor",
    });
    expect(r.config.devices[0].params[0]).toMatchObject({
      id: "Occupied",
      data_type: "bool",
      properties: ["read"],
    });
  });

  test("deterministic: endpoint order and repeated runs do not change the output", () => {
    const a: RaisingInput = { endpoints: [root, cctBulb(1), cctBulb(2)] };
    const b: RaisingInput = { endpoints: [cctBulb(2), cctBulb(1), root] };
    expect(JSON.stringify(raiseNodeConfig(a))).toBe(
      JSON.stringify(raiseNodeConfig(b))
    );
    expect(JSON.stringify(raiseNodeConfig(a))).toBe(
      JSON.stringify(raiseNodeConfig(a))
    );
  });

  test("origin carries the mapping version of the mapping used", () => {
    const mapping = { ...getBundledRuntimeMapping(), mapping_version: "9.9" };
    const r = raiseNodeConfig({ endpoints: [cctBulb()] }, mapping);
    expect(r.config.origin).toEqual({
      type: "derived",
      source: "matter",
      mapping_version: "9.9",
    });
  });
});

describe("[Unit Test]: raising input adapters", () => {
  test("native confirm shape: device type scalar, servers as an id array", () => {
    const input = raisingInputFromEndpointTree({
      deviceName: "Living Room Light",
      softwareVersionString: "1.0",
      endpoints: {
        "0x1": { deviceType: 269, clusters: { servers: [6, 8], clients: [] } },
      },
    });
    expect(input).toEqual({
      endpoints: [
        { endpointId: 1, deviceTypes: [269], servers: { 6: {}, 8: {} } },
      ],
      info: { name: "Living Room Light", fwVersion: "1.0" },
    });
  });

  test("topology walk shape: device type list, servers keyed by hex with attribute lists", () => {
    const input = raisingInputFromEndpointTree({
      endpoints: {
        "0x0": { clusters: { servers: { "0x1d": {}, "0x28": {} } } },
        "0x1": {
          deviceType: [0x010c, 0x0011],
          clusters: {
            servers: {
              "0x6": {},
              "0x300": { attributes: ["0x7", "0x400b"], featureMap: 16 },
            },
          },
        },
      },
    });
    expect(input.endpoints[1]).toEqual({
      endpointId: 1,
      deviceTypes: [0x010c, 0x0011],
      servers: { 6: {}, 0x300: { attributes: [7, 0x400b], featureMap: 16 } },
    });
    expect(input.info).toBeUndefined();
  });

  test("compressed cloud payload shape (dt / c.s / a) and values pass-through", () => {
    const input = raisingInputFromEndpointTree({
      info: { name: "Bulb", fw_version: "2.1", model: "X" },
      endpoints: {
        "0x1": {
          dt: "0x010c",
          c: {
            s: {
              "0x6": {},
              "0x300": {
                a: ["0x7"],
                values: { "0x400b": 153, "0x400c": "500" },
              },
            },
          },
        },
      },
    });
    expect(input.endpoints[0].servers[0x300]).toEqual({
      attributes: [7],
      values: { 0x400b: 153, 0x400c: "500" },
    });
    expect(input.info).toEqual({ name: "Bulb", fwVersion: "2.1", model: "X" });
    // and the whole pipeline works from that shape
    const r = raiseNodeConfig(input);
    expect(paramIds(r)).toEqual(["Power", "CCT"]);
    expect(r.config.devices[0].params[1].bounds).toEqual({
      min: 2000,
      max: 6536,
      step: 100,
    });
  });
});

describe("[Unit Test]: the mapping-1.1 full home (cross-implementation fixture)", () => {
  // The same tree the Go (cloud) and C (controller) engines pin: thermostat,
  // fan, temperature and light sensors, button, RVC, lock. All three must
  // derive the identical config.
  const fullHomeTree = {
    data_model: "matter",
    info: { name: "Home", fw_version: "2.0" },
    endpoints: {
      "0x0": { c: { s: { "0x1d": {}, "0x28": {} } } },
      "0x1": {
        dt: ["0x301"],
        c: {
          s: {
            "0x201": {
              fm: "0x3",
              a: ["0x0", "0x11", "0x12", "0x1c"],
              values: { "0x3": 700, "0x4": 3000, "0x5": 1600, "0x6": 3200 },
            },
          },
        },
      },
      "0x2": {
        dt: ["0x2b"],
        c: { s: { "0x202": { a: ["0x0", "0x2", "0x3"] } } },
      },
      "0x3": { dt: ["0x12E"], c: { s: { "0x402": { a: ["0x0"] } } } },
      "0x4": { dt: ["0x106"], c: { s: { "0x400": { a: ["0x0"] } } } },
      "0x5": { dt: ["0xf"], c: { s: { "0x3b": { fm: "0x1e" } } } },
      "0x6": {
        dt: ["0x74"],
        c: {
          s: {
            "0x54": {
              a: ["0x0", "0x1"],
              options: {
                "0x0": [
                  { label: "Quick", value: 1 },
                  { label: "Deep", value: 2 },
                ],
              },
            },
            "0x61": { a: ["0x4"] },
          },
        },
      },
      "0x7": { dt: ["0xa"], c: { s: { "0x101": { a: ["0x0"] } } } },
    },
  };

  const input = raisingInputFromEndpointTree(fullHomeTree);
  input.info = { ...input.info, type: "pure_matter", model: "Matter" };
  const r = raiseNodeConfig(input);

  test("derives the identical config the Go and C engines pin", () => {
    expect(r.config).toEqual({
      data_model: "default",
      origin: { type: "derived", source: "matter", mapping_version: "1.2" },
      info: {
        name: "Home",
        type: "pure_matter",
        fw_version: "2.0",
        model: "Matter",
      },
      devices: [
        {
          id: "Thermostat-EP1",
          type: "esp.device.thermostat",
          primary: "AC Mode",
          params: [
            {
              id: "AC Mode",
              type: "esp.param.ac-mode",
              data_type: "string",
              properties: ["read", "write"],
              ui_type: "esp.ui.dropdown",
              valid_strs: ["Off", "Auto", "Cool", "Heat", "Fan", "Dry"],
            },
            {
              id: "Temperature",
              type: "esp.param.temperature",
              data_type: "float",
              properties: ["read"],
              unit: "celsius",
            },
            {
              id: "Setpoint Low",
              type: "esp.param.setpoint-low-temperature",
              data_type: "float",
              properties: ["read", "write"],
              ui_type: "esp.ui.slider",
              bounds: { min: 7, max: 30, step: 1 },
              unit: "celsius",
            },
            {
              id: "Setpoint High",
              type: "esp.param.setpoint-high-temperature",
              data_type: "float",
              properties: ["read", "write"],
              ui_type: "esp.ui.slider",
              bounds: { min: 16, max: 32, step: 1 },
              unit: "celsius",
            },
          ],
        },
        {
          id: "Fan-EP2",
          type: "esp.device.fan",
          primary: "Power",
          params: [
            {
              id: "Power",
              type: "esp.param.power",
              data_type: "bool",
              properties: ["read", "write"],
              ui_type: "esp.ui.toggle",
            },
            {
              id: "Speed",
              type: "esp.param.speed",
              data_type: "int",
              properties: ["read", "write"],
              ui_type: "esp.ui.slider",
              bounds: { min: 0, max: 5, step: 1 },
            },
          ],
        },
        {
          id: "Temperature-EP3",
          type: "esp.device.temperature-sensor",
          primary: "Temperature",
          params: [
            {
              id: "Temperature",
              type: "esp.param.temperature",
              data_type: "float",
              properties: ["read"],
              unit: "celsius",
            },
          ],
        },
        {
          id: "Light Sensor-EP4",
          type: "esp.device.light-sensor",
          primary: "Illuminance",
          params: [
            {
              id: "Illuminance",
              type: "esp.param.illuminance",
              data_type: "float",
              properties: ["read"],
              unit: "lux",
            },
          ],
        },
        {
          id: "Button-EP5",
          type: "esp.device.generic-switch",
          params: [],
          events: [
            { id: "Press", type: "esp.event.press", severity: "info" },
            { id: "LongPress", type: "esp.event.long-press", severity: "info" },
            {
              id: "MultiPress",
              type: "esp.event.multi-press",
              severity: "info",
            },
          ],
        },
        {
          id: "RVC-EP6",
          type: "esp.device.robot-vacuum",
          primary: "Run Mode",
          params: [
            {
              id: "Run Mode",
              type: "esp.param.rvc-run-mode",
              data_type: "string",
              properties: ["read", "write"],
              ui_type: "esp.ui.dropdown",
              valid_strs: ["Quick", "Deep"],
            },
            {
              id: "State",
              type: "esp.param.rvc-state",
              data_type: "string",
              properties: ["read"],
              valid_strs: [
                "Stopped",
                "Running",
                "Paused",
                "Error",
                "Seeking Charger",
                "Charging",
                "Docked",
              ],
            },
          ],
        },
        {
          id: "Lock-EP7",
          type: "esp.device.lock",
          primary: "Lock State",
          params: [
            {
              id: "Lock State",
              type: "esp.param.lockstate",
              data_type: "int",
              properties: ["read", "write"],
              ui_type: "esp.ui.toggle",
              bounds: { min: 0, max: 1, step: 1 },
            },
          ],
        },
      ],
      services: [],
    });
  });

  test("event bindings tie the button's derived events to the Matter event paths", () => {
    expect(r.events).toEqual([
      {
        endpointId: 5,
        deviceId: "Button-EP5",
        eventId: "Press",
        eventType: "esp.event.press",
        severity: "info",
        cluster: 0x3b,
        matterEvent: 1,
      },
      expect.objectContaining({ eventId: "LongPress", matterEvent: 2 }),
      expect.objectContaining({ eventId: "MultiPress", matterEvent: 6 }),
    ]);
  });

  test("device-read mode options ride the RVC binding; null sentinels ride the capability", () => {
    const rvc = r.bindings.find(
      (b) => b.deviceId === "RVC-EP6" && b.paramId === "Run Mode"
    )!;
    expect(rvc.options).toEqual([
      { label: "Quick", value: 1 },
      { label: "Deep", value: 2 },
    ]);
    const temp = r.bindings.find(
      (b) => b.deviceId === "Temperature-EP3" && b.paramId === "Temperature"
    )!;
    expect(temp.capability?.matter_match.null_value).toBe(-32768);
  });

  test("float, mode-string and null-sentinel report translation", () => {
    expect(attributeToParams(r.bindings, 1, 0x201, 0, 2250)).toEqual([
      {
        deviceId: "Thermostat-EP1",
        paramId: "Temperature",
        paramType: "esp.param.temperature",
        value: 22.5,
      },
    ]);
    expect(attributeToParams(r.bindings, 4, 0x400, 0, 20001)[0].value).toBe(
      100.0
    );
    // SystemMode 5 (EmergencyHeat) folds to Heat; 99 falls back to Off.
    expect(attributeToParams(r.bindings, 1, 0x201, 0x1c, 5)[0].value).toBe(
      "Heat"
    );
    expect(attributeToParams(r.bindings, 1, 0x201, 0x1c, 99)[0].value).toBe(
      "Off"
    );
    // device_enum: the device's own labels.
    expect(attributeToParams(r.bindings, 6, 0x54, 1, 2)[0].value).toBe("Deep");
    // The null sentinel reports nothing (the device has no value).
    expect(attributeToParams(r.bindings, 3, 0x402, 0, -32768)).toEqual([]);
  });

  test("writes: when-selected lock commands, float setpoints, mode strings, ChangeToMode", () => {
    const lock = r.bindings.find((b) => b.deviceId === "Lock-EP7")!;
    expect(planParamWrite(lock, 1).command).toMatchObject({
      cluster: 0x101,
      command: 0x00,
    });
    expect(planParamWrite(lock, 0).command).toMatchObject({ command: 0x01 });

    const setpoint = r.bindings.find((b) => b.paramId === "Setpoint Low")!;
    expect(paramToAttributes(setpoint, 21.5)).toEqual([
      { endpointId: 1, cluster: 0x201, attribute: 0x12, value: 2150 },
    ]);

    const mode = r.bindings.find((b) => b.paramId === "AC Mode")!;
    expect(paramToAttributes(mode, "Cool")[0].value).toBe(3);
    expect(paramToAttributes(mode, "Tropical")).toEqual([]); // refused write

    const rvc = r.bindings.find((b) => b.paramId === "Run Mode")!;
    const change = planParamWrite(rvc, "Deep").command!;
    expect(change).toMatchObject({ endpointId: 6, cluster: 0x54, command: 0 });
    expect(change.args[0].value).toBe(2);
    const refused = planParamWrite(rvc, "Turbo"); // not one of the device's modes
    expect(refused.command).toBeUndefined();
    expect(refused.writes).toEqual([]);

    const speed = r.bindings.find((b) => b.paramId === "Speed")!;
    expect(paramToAttributes(speed, 3)[0].value).toBe(60);
  });
});

describe("[Unit Test]: bindings recovered from a stored derived config", () => {
  const stored = raiseNodeConfig({ endpoints: [root, cctBulb()] }).config;

  test("without a tree: endpoint from the device id, attributes from the capability", () => {
    const { bindings, unknownParams } = bindingsFromDerivedConfig(stored);
    expect(unknownParams).toEqual([]);
    expect(
      bindings.map((b) => [b.paramId, b.endpointId, b.cluster, b.attributes])
    ).toEqual([
      ["Power", 1, ON_OFF, [0]],
      ["Brightness", 1, LEVEL, [0]],
      ["CCT", 1, COLOR, [7]],
      ["Name", 0, BASIC_INFO, [5]],
    ]);
    expect(bindings.every((b) => b.capability !== undefined)).toBe(true);
  });

  test("with a tree: exact re-raise, hue/saturation via XY when the light lacks HS", () => {
    const tree: RaisingInput = {
      endpoints: [
        {
          endpointId: 1,
          deviceTypes: [0x010d],
          servers: {
            [ON_OFF]: {},
            [LEVEL]: {},
            [COLOR]: { featureMap: FEAT_XY | FEAT_CT },
          },
        },
      ],
    };
    const config = raiseNodeConfig(tree).config;
    const { bindings, unknownParams } = bindingsFromDerivedConfig(
      config,
      undefined,
      { tree }
    );
    expect(unknownParams).toEqual([]);
    expect(bindings.find((b) => b.paramId === "Hue")?.composite?.id).toBe(
      "xy_from_hs"
    );
    expect(bindings.find((b) => b.paramId === "Hue")?.attributes).toEqual(
      XY_ATTRS
    );
    // without a tree the reconstruction stays on the scalar HS path; a later
    // topology walk (rebindFromTopology) is what moves it to the composite
    const fallback = bindingsFromDerivedConfig(config);
    const saturation = fallback.bindings.find(
      (b) => b.paramId === "Saturation"
    );
    expect(saturation?.composite).toBeUndefined();
    expect(saturation?.capability?.capability).toBe("esp.param.saturation");
    expect(
      fallback.bindings.find((b) => b.paramId === "CCT")?.attributes
    ).toEqual([7]);
  });

  test("a partial tree never removes bindings: unreadable DeviceTypeList, bare ColorControl", () => {
    const stored = raiseNodeConfig({
      endpoints: [
        root,
        {
          endpointId: 1,
          deviceTypes: [0x010d],
          servers: {
            [ON_OFF]: {},
            [LEVEL]: {},
            [COLOR]: { featureMap: FEAT_XY | FEAT_CT },
          },
        },
      ],
    }).config;
    // walk without a device type, ColorControl advertising XY+CT attributes only
    const walked: RaisingInput = {
      endpoints: [
        { endpointId: 0, deviceTypes: [], servers: { 0x1d: {}, 0x28: {} } },
        {
          endpointId: 1,
          deviceTypes: [],
          servers: {
            [ON_OFF]: {},
            [LEVEL]: {},
            [COLOR]: { attributes: [3, 4, 7, 8] },
          },
        },
      ],
    };
    const { bindings, unknownParams } = bindingsFromDerivedConfig(
      stored,
      undefined,
      { tree: walked }
    );
    expect(unknownParams).toEqual([]);
    expect(bindings.map((b) => b.paramId).sort()).toEqual(
      stored.devices[0].params.map((p) => p.id).sort()
    );
    expect(bindings.find((b) => b.paramId === "Hue")?.composite?.id).toBe(
      "xy_from_hs"
    );
    expect(bindings.find((b) => b.paramId === "CCT")?.attributes).toEqual([7]);
    // device type falls back to what the params select
    expect(bindings.find((b) => b.paramId === "Power")?.matterDeviceType).toBe(
      0x010d
    );
    // a walk that lacks the cluster altogether leaves the binding as configured
    const bare: RaisingInput = {
      endpoints: [
        { endpointId: 1, deviceTypes: [0x010d], servers: { [ON_OFF]: {} } },
      ],
    };
    const kept = bindingsFromDerivedConfig(stored, undefined, {
      tree: bare,
    }).bindings;
    expect(kept.length).toBe(bindings.length);
    expect(kept.find((b) => b.paramId === "Hue")?.attributes).toEqual([0]);
  });

  test("unknown params and node-scoped params on multi-device configs are reported, not bound", () => {
    const config = {
      devices: [
        {
          id: "Light-EP1",
          type: "esp.device.lightbulb",
          params: [
            {
              id: "Power",
              type: "esp.param.power",
              data_type: "bool",
              properties: ["read", "write"],
            },
            {
              id: "Name",
              type: "esp.param.name",
              data_type: "string",
              properties: ["read", "write"],
            },
            {
              id: "Custom",
              type: "custom.param.foo",
              data_type: "int",
              properties: ["read"],
            },
          ],
        },
        {
          id: "Light-EP2",
          type: "esp.device.lightbulb",
          params: [
            {
              id: "Power",
              type: "esp.param.power",
              data_type: "bool",
              properties: ["read", "write"],
            },
          ],
        },
      ],
    };
    const { bindings, unknownParams } = bindingsFromDerivedConfig(config);
    expect(bindings.map((b) => `${b.deviceId}/${b.paramId}`)).toEqual([
      "Light-EP1/Power",
      "Light-EP2/Power",
    ]);
    expect(unknownParams).toEqual([
      { deviceId: "Light-EP1", paramId: "Name" },
      { deviceId: "Light-EP1", paramId: "Custom" },
    ]);
    expect(endpointFromDeviceId("Device-EP12")).toBe(12);
    expect(endpointFromDeviceId("Light")).toBeUndefined();
  });
});
describe("[Unit Test]: raising engine — unit and valid_values pass-through", () => {
  const TEMPERATURE = 0x0402;
  const DOOR_LOCK = 0x0101;
  const RVC_RUN_MODE = 0x0054;
  const RVC_OPERATIONAL_STATE = 0x0061;

  const lockStates: ValueLabel[] = [
    { value: 0, label: "Locked" },
    { value: 1, label: "Unlocked" },
    { value: 2, label: "Jammed" },
  ];

  // A synthetic mapping, not the bundled 1.1 JSON: the mapping repo adds these
  // fields in 1.2, so nothing vendored here declares them yet.
  const mapping: RuntimeMapping = {
    format: RUNTIME_MAPPING_FORMAT,
    requires: {
      transforms: ["identity", "scale", "device_enum", "string_enum_map"],
      conversions: [],
    },
    mapping_version: "1.2-synthetic",
    capabilities: [
      {
        capability: "esp.param.temperature",
        matter_match: {
          cluster: TEMPERATURE,
          attribute: 0,
          value_type: "int16",
        },
        transform: { type: "scale", factor: 100 },
        defaults: {
          id: "Temperature",
          data_type: "float",
          properties: ["read"],
          unit: "celsius",
        },
      },
      {
        capability: "esp.param.lockstate",
        matter_match: { cluster: DOOR_LOCK, attribute: 0, value_type: "uint8" },
        transform: { type: "identity" },
        defaults: {
          id: "Lock State",
          data_type: "int",
          properties: ["read"],
          bounds: { min: 0, max: 2, step: 1 },
          valid_values: lockStates,
        },
      },
      {
        capability: "esp.param.occupancy",
        matter_match: { cluster: OCCUPANCY, attribute: 0, value_type: "bool" },
        transform: { type: "identity" },
        defaults: {
          id: "Occupied",
          data_type: "bool",
          properties: ["read"],
          valid_values: [
            { value: false, label: "Clear" },
            { value: true, label: "Occupied" },
          ],
        },
      },
      {
        capability: "esp.param.rvc-state",
        matter_match: {
          cluster: RVC_OPERATIONAL_STATE,
          attribute: 4,
          value_type: "uint8",
        },
        transform: {
          type: "string_enum_map",
          map: [
            { rmng: "stopped", matter: 0 },
            { rmng: "seeking_charger", matter: 0x41 },
          ],
        },
        defaults: {
          id: "State",
          data_type: "string",
          properties: ["read"],
          valid_values: [
            { value: "stopped", label: "Stopped" },
            { value: "seeking_charger", label: "Seeking Charger" },
          ],
        },
      },
      {
        // device-read modes: instance data, and never a source of valid_values
        capability: "esp.param.rvc-run-mode",
        matter_match: {
          cluster: RVC_RUN_MODE,
          attribute: 1,
          value_type: "uint8",
        },
        transform: { type: "device_enum" },
        options_from: { attribute: 0, label_field: 0, value_field: 1 },
        defaults: {
          id: "Run Mode",
          data_type: "string",
          properties: ["read", "write"],
          ui_type: "esp.ui.dropdown",
        },
      },
    ],
    composites: [],
    device_types: [],
  };

  const endpoint: RaisingEndpoint = {
    endpointId: 1,
    deviceTypes: [0xfff3],
    servers: {
      [TEMPERATURE]: { attributes: [0] },
      [DOOR_LOCK]: { attributes: [0] },
      [OCCUPANCY]: { attributes: [0] },
      [RVC_OPERATIONAL_STATE]: { attributes: [4] },
      [RVC_RUN_MODE]: {
        attributes: [0, 1],
        options: {
          0: [
            { label: "Quick", value: 1 },
            { label: "Deep", value: 2 },
          ],
        },
      },
    },
  };

  const raised = raiseNodeConfig({ endpoints: [root, endpoint] }, mapping);
  const param = (id: string) =>
    raised.config.devices[0].params.find((p) => p.id === id)!;

  test("unit is carried from the capability defaults as a machine token", () => {
    expect(param("Temperature")).toEqual({
      id: "Temperature",
      type: "esp.param.temperature",
      data_type: "float",
      properties: ["read"],
      unit: "celsius",
    });
  });

  test("valid_values carries int labels and coexists with bounds", () => {
    expect(param("Lock State")).toMatchObject({
      data_type: "int",
      bounds: { min: 0, max: 2, step: 1 },
      valid_values: lockStates,
    });
    expect(param("Lock State").unit).toBeUndefined();
    expect(param("Lock State").valid_strs).toBeUndefined();
  });

  test("valid_values carries bool and string values, label distinct from value", () => {
    expect(param("Occupied").valid_values).toEqual([
      { value: false, label: "Clear" },
      { value: true, label: "Occupied" },
    ]);
    expect(param("State").valid_values).toEqual([
      { value: "stopped", label: "Stopped" },
      { value: "seeking_charger", label: "Seeking Charger" },
    ]);
  });

  test("the derived param owns its copy: mutating it leaves the mapping intact", () => {
    const copied = param("Lock State").valid_values!;
    expect(copied).not.toBe(lockStates);
    expect(copied[2]).not.toBe(lockStates[2]);
    copied[2].label = "Mangled";
    expect(lockStates[2].label).toBe("Jammed");
  });

  test("device-read modes stay valid_strs; Matter mode numbers stay on the binding", () => {
    expect(param("Run Mode").valid_strs).toEqual(["Quick", "Deep"]);
    expect(param("Run Mode").valid_values).toBeUndefined();
    expect(
      raised.bindings.find((b) => b.paramId === "Run Mode")?.options
    ).toEqual([
      { label: "Quick", value: 1 },
      { label: "Deep", value: 2 },
    ]);
  });

  test("both fields are optional: a param declaring neither carries neither key", () => {
    // Against the real bundled mapping (1.2): dimensioned params now carry a unit,
    // but an undimensioned one must gain no keys at all — the fields are additive,
    // not defaulted.
    const r = raiseNodeConfig({ endpoints: [root, cctBulb()] });
    const params = r.config.devices.flatMap((d) => d.params);
    const undimensioned = params.filter(
      (p) => p.type === "esp.param.power" || p.type === "esp.param.name"
    );
    expect(undimensioned.length).toBeGreaterThan(0);
    for (const p of undimensioned) {
      expect(Object.keys(p)).not.toContain("unit");
      expect(Object.keys(p)).not.toContain("valid_values");
    }
    // and the ones that do declare a unit carry it as a bare token, not a symbol
    const cct = params.find((p) => p.type === "esp.param.cct");
    expect(cct?.unit).toBe("kelvin");
  });
});
