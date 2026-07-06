/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from "fs";
import path from "path";
import { ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import {
  toFabricData,
  toFabricInstance,
  toGroupData,
  toGroupNodeDetails,
  transformFabrics,
  transformGroupInstance,
} from "../../src/services/ESPRMNGMatterHelpers/TransformGroupsResponse";
import { transformGroupNodeDetails } from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";
import type { ESPNodeGroupWithExtras } from "../../src/types/io/output";

const RMNG_FABRIC_GROUP: ESPNodeGroupWithExtras = {
  group_id: "fabric-1",
  group_name: "Home Fabric",
  node_ids: ["thing-1"],
  node_details: {
    "thing-1": {
      capabilities: {
        matter: { matter_node_id: "ABC123" },
      },
    },
  },
  matter: {
    fabric_id: "fab-1",
    root_ca: "ca-cert",
    ipk: "ipk-hex",
    group_cat_id_admin: "admin-cat",
    group_cat_id_operate: "operate-cat",
  },
};

const RMNG_PLAIN_GROUP: ESPNodeGroupWithExtras = {
  group_id: "group-1",
  group_name: "Plain Group",
  node_ids: ["node-1"],
};

describe("[Unit Test]: TransformGroupsResponse (RMNG shapes)", () => {
  test("matches RainMaker module slots", () => {
    const root = path.join(
      __dirname,
      "../../src/services/ESPRMNGMatterHelpers/TransformGroupsResponse"
    );
    expect(fs.existsSync(path.join(root, "TransformGroupInstance.ts"))).toBe(true);
    expect(fs.existsSync(path.join(root, "TransformFabricInstance.ts"))).toBe(true);
    expect(fs.existsSync(path.join(root, "TransformFabrics.ts"))).toBe(true);
    expect(fs.existsSync(path.join(root, "TransformFabricDetails.ts"))).toBe(true);
  });

  test("toGroupData maps RMNG snake_case group fields", () => {
    const data = toGroupData(RMNG_FABRIC_GROUP);
    expect(data.groupId).toBe("fabric-1");
    expect(data.groupName).toBe("Home Fabric");
    expect(data.nodeIds).toEqual(["thing-1"]);
    expect(data.nodeDetails?.["thing-1"]?.capabilities?.matter).toEqual({
      matter_node_id: "ABC123",
    });
  });

  test("toFabricData uses inline matter capability block", () => {
    const data = toFabricData(RMNG_FABRIC_GROUP);
    expect(data.isMatter).toBe(true);
    expect(data.matter?.fabric_id).toBe("fab-1");
    expect(data.fabricDetails?.rootCa).toBe("ca-cert");
  });

  test("transformGroupInstance returns ESPRMNGFabric when matter is present", () => {
    const fabric = transformGroupInstance(RMNG_FABRIC_GROUP);
    expect(fabric).toBeInstanceOf(ESPRMNGFabric);
    expect((fabric as ESPRMNGFabric).fabricDetails?.fabric_id).toBe("fab-1");
  });

  test("transformGroupInstance returns ESPRMNGGroup for non-Matter groups", () => {
    const group = transformGroupInstance(RMNG_PLAIN_GROUP);
    expect(group).toBeInstanceOf(ESPRMNGGroup);
    expect(group.groupId).toBe("group-1");
  });

  test("transformFabrics filters only matter-capable groups", () => {
    const fabrics = transformFabrics([RMNG_FABRIC_GROUP, RMNG_PLAIN_GROUP]);
    expect(fabrics).toHaveLength(1);
    expect(fabrics[0]).toBeInstanceOf(ESPRMNGFabric);
  });

  test("toFabricInstance matches transformGroupInstance for fabric entries", () => {
    expect(toFabricInstance(RMNG_FABRIC_GROUP).groupId).toBe("fabric-1");
  });

  test("toGroupNodeDetails preserves RMNG node_details map", () => {
    expect(toGroupNodeDetails(RMNG_FABRIC_GROUP)).toEqual(
      RMNG_FABRIC_GROUP.node_details
    );
  });

  test("transformGroupNodeDetails builds Matter stubs from capability map", () => {
    const stubs = transformGroupNodeDetails(
      "fabric-1",
      RMNG_FABRIC_GROUP.node_details!,
      "fab-1"
    );
    expect(stubs).toHaveLength(1);
    expect(stubs[0].matterNodeId).toBe("ABC123");
    expect(stubs[0].fabricId).toBe("fab-1");
  });
});
