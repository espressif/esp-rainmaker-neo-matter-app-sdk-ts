/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

const MATTER_ACCESSORY_NODE_ID = "UE47wrjdFfFDJnVsiqGkrv";

const matterAccessoryDeviceNodeDetails = {
  id: MATTER_ACCESSORY_NODE_ID,
  node_id: MATTER_ACCESSORY_NODE_ID,
  role: "secondary",
  primary: false,
  cmd_resp: false,
  status: { connectivity: { connected: false } },
  is_matter: true,
  node_type: "pure_matter",
  matter_node_id: "064E38478154D66B",
  mapping_timestamp: 1779342740,
  metadata: {
    Matter: {
      deviceName: "Matter Accessory",
      deviceType: 256,
      endpoints: {
        "0x0": {
          clusters: {
            servers: {
              "0x1d": { attributes: null },
              "0x1f": { attributes: null },
              "0x28": { attributes: null },
              "0x30": { attributes: null },
              "0x33": { attributes: null },
              "0x3c": { attributes: null },
              "0x3e": { attributes: null },
              "0x3f": { attributes: null },
            },
          },
        },
        "0x1": {
          clusters: {
            servers: {
              "0x1d": { attributes: null },
              "0x3": { attributes: null },
              "0x4": { attributes: null },
              "0x6": { attributes: null },
              "0x62": { attributes: null },
            },
          },
        },
      },
      group_id: "NbpV5kqXxpLhpQbAyrUa9c",
      isRainmaker: false,
      manufacturerName: "Matter.js Test Vendor",
      productId: 32768,
      productName: "Matter.js Test Product",
      softwareVersion: 0,
      softwareVersionString: "0",
      vendorId: 65521,
    },
  },
};

export { MATTER_ACCESSORY_NODE_ID, matterAccessoryDeviceNodeDetails };
