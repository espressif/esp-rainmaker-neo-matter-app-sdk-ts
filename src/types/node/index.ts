/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ClusterParamResolver,
  XyColorComponent,
} from "../../config/cluster.types";
import type { ESPRMNeoMatterNodeType } from "../../utils/constants";

/** Parsed Matter endpoint topology (from node config or commissioning metadata). */
export interface ESPRMNeoMatterEndpoint {
  endpointId: number;
  deviceType?: number;
  serverClusters: number[];
  clientClusters: number[];
  /** Attribute ids per server cluster, when the source carried them. */
  serverClusterAttributes?: Record<number, number[]>;
}

/** Identity/context inputs for building an {@link ESPRMNeoMatterNode}. */
export interface ESPRMNeoMatterNodeContext {
  /** RMNeo cloud node id (equals matterNodeId for pure Matter nodes). */
  nodeId: string;
  groupId: string;
  matterNodeId?: string;
  fabricId?: string;
  nodeType?: ESPRMNeoMatterNodeType;
  /** Display name (node config `info.name` / metadata `deviceName`). */
  deviceName?: string;
  fwVersion?: string;
  model?: string;
}

/**
 * Matter addressing for one compiled UI param — everything the Matter
 * transport needs to read/write/invoke it over the fabric.
 */
export interface ESPRMNeoMatterParamAddress {
  /** Owning device id (endpoint hex, e.g. `"0x1"`). */
  deviceId: string;
  /** Compiled param id (e.g. `"Power"` or raw `"server:0x6"`). */
  paramId: string;
  endpointId: number;
  clusterId: number;
  clusterType: "server" | "client";
  /**
   * Attribute id compiled onto the param for subscription routing. Mirrors the
   * classic SDK: intentionally `undefined` for command-written params so shadow
   * rewrites fall back to the registry's `valueAttribute`.
   */
  attributeId?: number;
  /** Attribute to READ for the current value (always set for registry params). */
  valueAttribute?: number;
  writeAsCommand?: boolean;
  commandId?: number;
  dataType?: string;
  rawModes?: Record<string, number>;
  resolver?: ClusterParamResolver;
  /**
   * XY-compound color backing: the param has no attribute of its own — its
   * value derives from the endpoint's (CurrentX, CurrentY) pair and writes
   * invoke `MoveToColor`. `attributeId`/`valueAttribute`/`resolver` are unset.
   */
  xyColorComponent?: XyColorComponent;
  /**
   * Mapping binding for params of a node built from a derived RainMaker Neo
   * config: value translation and command selection go through the mapping's
   * transforms instead of a cluster-registry resolver. Composite bindings
   * (hue/saturation over XY) list every attribute they depend on.
   */
  binding?: import("../../mapping/raise").RaisingBinding;
}

/** Compiled node model: base wire config + Matter addressing index. */
export interface ESPRMNeoMatterNodeModel {
  nodeConfig: import("@espressif/rainmaker-neo-base-sdk").NodeConfigAPI;
  /** Keyed `"<deviceId>::<paramId>"`. */
  paramIndex: Record<string, ESPRMNeoMatterParamAddress>;
  endpoints: ESPRMNeoMatterEndpoint[];
}
