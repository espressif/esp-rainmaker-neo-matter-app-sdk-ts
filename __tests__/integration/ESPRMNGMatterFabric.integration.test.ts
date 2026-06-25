/**
 * @jest-environment jsdom
 */

/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * RMNG Matter integration tests (real backend, no devices).
 *
 * Focus: end‑to‑end calls that are safe without a live Matter device:
 * - Configure base + Matter SDK against a real RMNG environment.
 * - Login with a real test user.
 * - Create a Matter fabric via createNewFabric().
 * - Retrieve that fabric via getFabricById().
 * - Clean up by deleting the created fabric.
 *
 * These tests are skipped automatically if required env vars are missing.
 */

import {
  ESPRMNGBase,
  ESPRMNGUser,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterBase } from "../../src/ESPRMNGMatterBase";
import "../../src/methods/ESPRMNGUser/CreateNewFabric";
import "../../src/methods/ESPRMNGUser/GetFabricById";
import { getIntegrationTestConfig, getIntegrationTestUser } from "./setup";

describe("ESPRMNG Matter Fabric Integration (real RMNG backend)", () => {
  const matterVendorId =
    process.env.RMNG_MATTER_VENDOR_ID || process.env.MATTER_VENDOR_ID || "0x131B";

  const config = (() => {
    try {
      return getIntegrationTestConfig();
    } catch (error) {
      console.warn(
        "[ESPRMNGMatter] Skipping Matter integration tests – config error:",
        (error as Error).message
      );
      return null;
    }
  })();

  const testUser = getIntegrationTestUser();

  if (!config || !testUser) {
    it("skips RMNG Matter integration tests when env/config is missing", () => {
      expect(true).toBe(true);
    });
    return;
  }

  let esprmUser: ESPRMNGUser | null = null;
  let createdFabric: { delete?: () => Promise<unknown> } | null = null;

  beforeAll(async () => {
    // Initialise base SDK
    ESPRMNGBase.init(config);

    // Configure Matter SDK (adapter not required for HTTP-only flows)
    ESPRMNGMatterBase.configure({
      ...config,
      matterVendorId,
    } as any);

    const auth = ESPRMNGBase.getAuthInstance();
    esprmUser = await auth.login(testUser.username, testUser.password);
  }, 60000);

  afterAll(async () => {
    // Delete the created fabric even when an assertion in the test body threw
    // (afterAll runs on both success and failure, so the fabric never leaks).
    if (createdFabric?.delete) {
      try {
        await createdFabric.delete();
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn("[ESPRMNGMatter] Failed to delete test fabric:", error);
      }
    }
  });

  it(
    "creates a Matter fabric and retrieves it by ID",
    async () => {
      if (!esprmUser) {
        throw new Error("Auth/login failed; esprmUser is null");
      }

      // Unique fabric name for this run
      const name = `sdk-matter-fabric-${Date.now()}`;

      // Create a new Matter fabric
      const fabric: any = await (esprmUser as any).createNewFabric(name);
      createdFabric = fabric;

      expect(fabric).toBeDefined();
      expect(fabric.groupId).toBeDefined();
      expect(fabric.groupName).toBe(name);

      const groupId = fabric.groupId as string;

      // Fetch the fabric back by ID using Matter-aware helper
      const fetched = await (esprmUser as any).getFabricById(groupId);

      expect(fetched).toBeDefined();
      expect(fetched.groupId).toBe(groupId);
      expect(fetched.groupName).toBe(name);
      // Cleanup happens in afterAll so it runs even if an assertion above fails.
    },
    60000
  );
});

