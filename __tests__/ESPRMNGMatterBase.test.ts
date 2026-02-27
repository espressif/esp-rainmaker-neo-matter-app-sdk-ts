/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
// @ts-nocheck

import { ESPRMNGMatterBase } from "../src/ESPRMNGMatterBase";
import type { ESPRMNGMatterAdapterInterface } from "../src/types/input";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGBase: {
      ...actual.ESPRMNGBase,
      init: jest.fn(),
    },
  };
});

describe("[Unit Test]: ESPRMNGMatterBase", () => {
  let originalAdapter: ESPRMNGMatterAdapterInterface | null | undefined;
  let originalVendorId: string | undefined;

  beforeEach(() => {
    originalAdapter = ESPRMNGMatterBase.ESPRMNGMatterAdapter;
    originalVendorId = ESPRMNGMatterBase.matterVendorId;
  });

  afterEach(() => {
    ESPRMNGMatterBase.ESPRMNGMatterAdapter = originalAdapter;
    if (originalVendorId !== undefined) {
      ESPRMNGMatterBase.matterVendorId = originalVendorId;
    }
  });

  describe("Static properties", () => {
    test("should expose ESPRMNGMatterAdapter and matterVendorId", () => {
      expect("ESPRMNGMatterAdapter" in ESPRMNGMatterBase).toBe(true);
      expect("matterVendorId" in ESPRMNGMatterBase).toBe(true);
    });

    test("should allow setting matterVendorId", () => {
      ESPRMNGMatterBase.matterVendorId = "0x1234";
      expect(ESPRMNGMatterBase.matterVendorId).toBe("0x1234");
    });

    test("should allow setting ESPRMNGMatterAdapter", () => {
      const mockAdapter: ESPRMNGMatterAdapterInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      ESPRMNGMatterBase.ESPRMNGMatterAdapter = mockAdapter;
      expect(ESPRMNGMatterBase.ESPRMNGMatterAdapter).toBe(mockAdapter);
    });
  });

  describe("configure()", () => {
    test("should configure matterVendorId and adapter and call ESPRMNGBase.init", () => {
      const { ESPRMNGBase } = require("@espressif/rmng-base-sdk");

      const mockAdapter: ESPRMNGMatterAdapterInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      const config = {
        baseUrl: "https://api.rmng.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
        matterVendorId: "0x131B",
        matterAdapter: mockAdapter,
      } as any;

      ESPRMNGMatterBase.configure(config);

      expect(ESPRMNGMatterBase.matterVendorId).toBe("0x131B");
      expect(ESPRMNGMatterBase.ESPRMNGMatterAdapter).toBe(mockAdapter);
      expect(ESPRMNGBase.init).toHaveBeenCalledWith(config);
    });

    test("should throw when matterVendorId is missing or empty", () => {
      const baseConfig: any = {
        baseUrl: "https://api.rmng.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
      };

      expect(() =>
        ESPRMNGMatterBase.configure({ ...baseConfig, matterVendorId: "" })
      ).toThrow();

      expect(() =>
        // @ts-expect-error testing runtime validation
        ESPRMNGMatterBase.configure({ ...baseConfig })
      ).toThrow();
    });
  });

  describe("requireMatterAdapter()", () => {
    test("should throw when adapter is not configured", () => {
      ESPRMNGMatterBase.ESPRMNGMatterAdapter = null;
      expect(() => ESPRMNGMatterBase.requireMatterAdapter()).toThrow();
    });

    test("should not throw when adapter is configured with generateCSR", () => {
      const mockAdapter: ESPRMNGMatterAdapterInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };
      ESPRMNGMatterBase.ESPRMNGMatterAdapter = mockAdapter;

      expect(() => ESPRMNGMatterBase.requireMatterAdapter()).not.toThrow();
    });
  });
});

