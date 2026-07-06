/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import { MatterValidationErrorCodes } from "../../src/utils/constants";
import "../../src/methods/ESPRMNGFabric/IssueUserNoC";
import "../../src/methods/ESPRMNGFabric/GetFabricDetails";

describe("[Unit Test]: ESPRMNGFabric - issueUserNoC()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    ESPRMNGMatterBase.setMatterCommissioningAdaptor(null);
  });

  test("should throw when csr is missing and adaptor is not configured", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    await expect(
      fabric.issueUserNoC({} as any)
    ).rejects.toThrow(/Matter commissioning adaptor is not configured/);
  });

  test("should generate csr via adaptor when csr is omitted", async () => {
    const fabric = new ESPRMNGFabric(
      {
        groupId: "g1",
        groupName: "Fabric",
        nodeIds: [],
        subgroups: [],
      },
      { root_ca: "ca", fabric_id: "fid-1" }
    );

    ESPRMNGMatterBase.setMatterCommissioningAdaptor({
      generateCSR: jest.fn().mockResolvedValue({ csr: "generated-csr" }),
      startEcosystemCommissioning: jest.fn(),
      postMessage: jest.fn(),
    });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        message: "ok",
        noc: "user-noc-123",
        matter_user_id: "user-1",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    await fabric.issueUserNoC();

    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      "/v1/groups/g1/matter-nocs",
      { csr: "generated-csr" }
    );
  });

  test("should call ESPSigV4APIManager.request with correct URL and body", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "g1",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    const apiInstance = {
      request: jest.fn().mockResolvedValue({
        message: "ok",
        noc: "user-noc-123",
        matter_user_id: "user-1",
      }),
    };

    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as any);

    const result = await fabric.issueUserNoC("csr-data");

    expect(ESPSigV4APIManager.getInstance).toHaveBeenCalled();
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      "/v1/groups/g1/matter-nocs",
      { csr: "csr-data" }
    );
    expect(result.message).toBe("ok");
    expect(result.noc).toBe("user-noc-123");
    expect(result.matter_user_id).toBe("user-1");
  });

  test("should reject with MISSING_GROUP_ID when groupId is empty", async () => {
    const fabric = new ESPRMNGFabric({
      groupId: "",
      groupName: "Fabric",
      nodeIds: [],
      subgroups: [],
    });

    // csr is supplied so the adaptor path is skipped and the groupId guard is reached.
    await expect(fabric.issueUserNoC("csr-data")).rejects.toMatchObject({
      code: MatterValidationErrorCodes.MISSING_GROUP_ID,
    });
  });
});

