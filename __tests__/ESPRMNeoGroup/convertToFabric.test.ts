/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPSigV4APIManager,
  ESPRMNeoGroup,
} from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import "../../src/methods/ESPRMNeoGroup/ConvertToFabric";

describe("[Unit Test]: ESPRMNeoGroup - convertToFabric()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when group already has Matter fabric details", async () => {
    const group = new ESPRMNeoFabric(
      { groupId: "g1", groupName: "Fabric" },
      { fabric_id: "fab-1", root_ca: "root-ca" }
    );

    await expect(
      (
        group as ESPRMNeoGroup & {
          convertToFabric(): Promise<ESPRMNeoFabric>;
        }
      ).convertToFabric()
    ).rejects.toMatchObject({
      code: "FABRIC_CONVERSION_FAILED",
    });
  });

  test("should call POST /v1/groups/{groupId}/capabilities for a plain group", async () => {
    const group = new ESPRMNeoGroup({
      groupId: "g1",
      groupName: "Home",
      nodeIds: ["n1"],
    });

    const apiInstance = {
      request: jest
        .fn()
        .mockResolvedValueOnce({ groups: [] })
        .mockResolvedValueOnce({
          matter: {
            fabric_id: "fab-1",
            root_ca: "root-ca",
            ipk: "ipk",
          },
        }),
    };
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue(apiInstance as never);

    const fabric = await (
      group as ESPRMNeoGroup & {
        convertToFabric(): Promise<ESPRMNeoFabric>;
      }
    ).convertToFabric();

    expect(fabric).toBeInstanceOf(ESPRMNeoFabric);
    expect(fabric.fabricDetails?.fabric_id).toBe("fab-1");
    expect(apiInstance.request).toHaveBeenCalledWith(
      "POST",
      "/v1/groups/g1/capabilities",
      { capabilities: ["matter"] }
    );
  });
});
