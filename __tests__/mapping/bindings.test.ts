/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  attributeToParams,
  bindingsFromDerivedConfig,
  hsToXy,
  paramToAttributes,
  planParamWrite,
  raiseNodeConfig,
  subscriptionPaths,
  type RaisingInput,
} from "../../src/mapping";

const paramToCommand = (
  ...args: Parameters<typeof planParamWrite>
): ReturnType<typeof planParamWrite>["command"] =>
  planParamWrite(...args).command;

const ON_OFF = 0x0006;
const LEVEL = 0x0008;
const COLOR = 0x0300;
const FEAT_HS = 1 << 0;
const FEAT_XY = 1 << 3;
const FEAT_CT = 1 << 4;

function lightTree(featureMap: number): RaisingInput {
  return {
    endpoints: [
      { endpointId: 0, deviceTypes: [], servers: { 0x1d: {}, 0x28: {} } },
      {
        endpointId: 1,
        deviceTypes: [0x010d],
        servers: { [ON_OFF]: {}, [LEVEL]: {}, [COLOR]: { featureMap } },
      },
    ],
  };
}

const hsLight = raiseNodeConfig(lightTree(FEAT_HS | FEAT_XY | FEAT_CT));
const xyLight = raiseNodeConfig(lightTree(FEAT_XY | FEAT_CT));
const byId = (bs: typeof hsLight.bindings, id: string) =>
  bs.find((b) => b.paramId === id)!;

describe("[Unit Test]: param -> Matter", () => {
  test("scalar params produce one transformed attribute write", () => {
    expect(
      paramToAttributes(byId(hsLight.bindings, "Brightness"), 100)
    ).toEqual([{ endpointId: 1, cluster: LEVEL, attribute: 0, value: 254 }]);
    expect(paramToAttributes(byId(hsLight.bindings, "CCT"), 4000)).toEqual([
      { endpointId: 1, cluster: COLOR, attribute: 7, value: 250 },
    ]);
    expect(
      paramToAttributes(byId(hsLight.bindings, "Power"), true)[0].value
    ).toBe(1);
    expect(
      paramToAttributes(byId(hsLight.bindings, "Light Mode"), 1)[0].value
    ).toBe(0);
  });

  test("the node-scoped Name truncates to the Matter label length", () => {
    const [w] = paramToAttributes(
      byId(hsLight.bindings, "Name"),
      "x".repeat(40)
    );
    expect(w).toMatchObject({ endpointId: 0, cluster: 0x28, attribute: 5 });
    expect(w.value).toBe("x".repeat(32));
  });

  test("composite params write both XY attributes from hue + current saturation", () => {
    const hue = byId(xyLight.bindings, "Hue");
    const writes = paramToAttributes(hue, 120, { "esp.param.saturation": 100 });
    const [x, y] = hsToXy(120, 100);
    expect(writes).toEqual([
      { endpointId: 1, cluster: COLOR, attribute: 3, value: x },
      { endpointId: 1, cluster: COLOR, attribute: 4, value: y },
    ]);
  });

  test("write_as commands: value-selected On/Off and $value substitution", () => {
    const off = paramToCommand(byId(hsLight.bindings, "Power"), false)!;
    expect(off).toMatchObject({
      endpointId: 1,
      cluster: ON_OFF,
      command: 0,
      name: "Off",
      args: [],
    });
    expect(paramToCommand(byId(hsLight.bindings, "Power"), true)?.name).toBe(
      "On"
    );
    const level = paramToCommand(byId(hsLight.bindings, "Brightness"), 50)!;
    expect(level.name).toBe("MoveToLevelWithOnOff");
    expect(level.args.map((a) => [a.name, a.value])).toEqual([
      ["Level", 128],
      ["TransitionTime", 0],
      ["OptionsMask", 0],
      ["OptionsOverride", 0],
    ]);
    const cct = paramToCommand(byId(hsLight.bindings, "CCT"), 2700)!;
    expect(cct.args[0]).toMatchObject({
      name: "ColorTemperatureMireds",
      value: 370,
    });
    // composite params command through MoveToColor with the conversion's outputs
    const hue = paramToCommand(byId(xyLight.bindings, "Hue"), 120, {
      "esp.param.saturation": 100,
    })!;
    const [x, y] = hsToXy(120, 100);
    expect(hue).toMatchObject({
      endpointId: 1,
      cluster: COLOR,
      command: 7,
      name: "MoveToColor",
    });
    expect(hue.args.map((a) => [a.name, a.value])).toEqual([
      ["ColorX", x],
      ["ColorY", y],
      ["TransitionTime", 0],
      ["OptionsMask", 0],
      ["OptionsOverride", 0],
    ]);
    // Light Mode has no command form (ColorMode follows the color commands)
    expect(
      paramToCommand(byId(hsLight.bindings, "Light Mode"), 2)
    ).toBeUndefined();
  });
});

describe("[Unit Test]: Matter -> params", () => {
  test("scalar reports translate and type bools", () => {
    expect(attributeToParams(hsLight.bindings, 1, ON_OFF, 0, 1)).toEqual([
      {
        deviceId: "Light-EP1",
        paramId: "Power",
        paramType: "esp.param.power",
        value: true,
      },
    ]);
    expect(attributeToParams(hsLight.bindings, 1, LEVEL, 0, 254)[0].value).toBe(
      100
    );
    expect(attributeToParams(hsLight.bindings, 1, COLOR, 7, 250)[0].value).toBe(
      4000
    );
    expect(attributeToParams(hsLight.bindings, 1, COLOR, 8, 1)[0].value).toBe(
      1
    ); // XY mode folds to HSV
    expect(
      attributeToParams(hsLight.bindings, 0, 0x28, 5, "Kitchen")[0]
    ).toMatchObject({
      paramId: "Name",
      value: "Kitchen",
    });
  });

  test("unrelated reports produce nothing", () => {
    expect(attributeToParams(hsLight.bindings, 1, COLOR, 0x4001, 2)).toEqual(
      []
    );
    expect(attributeToParams(hsLight.bindings, 2, ON_OFF, 0, 1)).toEqual([]);
  });

  test("an XY report updates hue and saturation together, once", () => {
    const [x, y] = hsToXy(240, 100);
    const updates = attributeToParams(xyLight.bindings, 1, COLOR, 3, x, {
      4: y,
    });
    expect(updates.map((u) => [u.paramId, u.value])).toEqual([
      ["Hue", 240],
      ["Saturation", 100],
    ]);
  });

  test("subscription paths are the distinct attributes behind the bindings", () => {
    expect(subscriptionPaths(xyLight.bindings)).toEqual([
      { endpointId: 1, cluster: ON_OFF, attribute: 0 },
      { endpointId: 1, cluster: LEVEL, attribute: 0 },
      { endpointId: 1, cluster: COLOR, attribute: 7 },
      { endpointId: 1, cluster: COLOR, attribute: 8 },
      { endpointId: 1, cluster: COLOR, attribute: 3 },
      { endpointId: 1, cluster: COLOR, attribute: 4 },
      { endpointId: 0, cluster: 0x28, attribute: 5 },
    ]);
  });

  test("round trip through a stored config without a tree", () => {
    const { bindings } = bindingsFromDerivedConfig(hsLight.config);
    const [w] = paramToAttributes(byId(bindings, "Hue"), 90);
    expect(w).toEqual({
      endpointId: 1,
      cluster: COLOR,
      attribute: 0,
      value: 64,
    });
    expect(attributeToParams(bindings, 1, COLOR, 0, 64)[0].value).toBe(91); // 0-254 quantisation
  });
});

describe("[Unit Test]: planParamWrite", () => {
  test("returns the attribute writes and the command of one translation", () => {
    const hue = byId(xyLight.bindings, "Hue");
    const sat = { "esp.param.saturation": 100 };
    const plan = planParamWrite(hue, 120, sat);
    expect(plan.writes).toEqual(paramToAttributes(hue, 120, sat));
    expect(plan.command).toEqual(paramToCommand(hue, 120, sat));
    expect(plan.command?.name).toBe("MoveToColor");
    // no command form: writes only
    const name = byId(xyLight.bindings, "Name");
    const namePlan = planParamWrite(name, "Lamp");
    expect(namePlan.command).toBeUndefined();
    expect(namePlan.writes).toEqual(paramToAttributes(name, "Lamp"));
  });
});
