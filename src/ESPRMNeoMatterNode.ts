/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoNode } from "@espressif/rainmaker-neo-base-sdk";
import type {
  ESPRMNeoMatterEndpoint,
  ESPRMNeoMatterNodeContext,
  ESPRMNeoMatterNodeModel,
  ESPRMNeoMatterParamAddress,
} from "./types/node";
import type { ESPRMNeoMatterNodeConfigPayload } from "./types/io/input";
import type {
  DerivedNodeConfig,
  RaisingBinding,
  RaisingInput,
} from "./mapping/raise";
import { compileDerivedNodeModel } from "./services/ESPRMNeoMatterHelpers/DerivedNodeModel";
import {
  compileMatterNodeModel,
  parseEndpointsFromMatterMetadata,
  parseEndpointsFromNodeConfig,
} from "./services/ESPRMNeoMatterHelpers/BuildMatterNodeModel";
import { formatHexId } from "./utils/helpers/hexId";
import { matterLocalTransport } from "./services/ESPRMNeoMatterTransport/MatterLocalTransport";
import {
  ESPRMNeoMatterNodeType,
  MATTER_LOCAL_TRANSPORT_KEY,
  MatterSubscriptionChannelIds,
  SHADOW_SUBSCRIPTION_CHANNEL_ID,
} from "./utils/constants";

const EP1_ENDPOINT_ID = 1;

/**
 * A Matter node on the RMNeo stack.
 *
 * Pure Matter nodes have no RainMaker firmware and no cloud params of their
 * own. Their devices/params come from one of two places: compiled from the
 * Matter endpoint/cluster topology (cloud node config, or commissioning
 * metadata as a fallback) through the app-supplied cluster registry, or taken
 * from a *derived* RainMaker Neo config and bound to Matter attributes through
 * the mapping (`fromDerivedNodeConfig`). Either way control flows over the
 * Matter fabric (`matter_local` transport).
 */
export class ESPRMNeoMatterNode extends ESPRMNeoNode {
  /** Canonical Matter marker (used by subscription channel `supportsNode`). */
  readonly isMatter = true;
  nodeType: ESPRMNeoMatterNodeType;
  /** 64-bit operational node id, 16-hex (== nodeId for pure Matter nodes). */
  matterNodeId?: string;
  fabricId?: string;
  endpoints: ESPRMNeoMatterEndpoint[];
  /** Raw `metadata.Matter` when built from commissioning metadata. */
  matterMetadata?: Record<string, unknown>;
  /** Matter addressing per compiled param, keyed `"<deviceId>::<paramId>"`. */
  readonly matterParamIndex: Record<string, ESPRMNeoMatterParamAddress>;
  /**
   * The stored config when the node was built from a derived RainMaker Neo
   * config (`data_model: "default"`, `origin.type: "derived"`). `this.config`
   * carries the same devices with the Matter marker so the base SDK keeps the
   * node shadowless.
   */
  derivedConfig?: DerivedNodeConfig;
  /** Param bindings of a derived node; undefined for registry-compiled nodes. */
  matterBindings?: RaisingBinding[];
  /** Set once the bindings were confirmed against the device's own topology. */
  derivedBindingsVerified = false;
  /** Latest raw attribute values seen (reads, reports, writes), for composites. */
  readonly matterAttributeCache: Record<string, unknown> = {};

  private constructor(
    model: ESPRMNeoMatterNodeModel,
    ctx: ESPRMNeoMatterNodeContext
  ) {
    super(model.nodeConfig, ctx.groupId);

    this.nodeType = ctx.nodeType ?? ESPRMNeoMatterNodeType.pureMatter;
    this.matterNodeId = ctx.matterNodeId ?? ctx.nodeId;
    this.fabricId = ctx.fabricId;
    this.endpoints = model.endpoints;
    this.matterParamIndex = model.paramIndex;

    // Pure Matter nodes have no MQTT shadow: control rides the Matter fabric
    // only, and updates arrive on the "matter" subscription channel. The
    // matter_local transport becomes AVAILABLE only when discovery finds the
    // node on the LAN (addTransport), so a fresh node is unreachable-by-design
    // until then.
    this.transportOrder = [MATTER_LOCAL_TRANSPORT_KEY];
    this.availableTransports = {};
    this.addCustomTransportManager(
      MATTER_LOCAL_TRANSPORT_KEY,
      matterLocalTransport
    );
    this.subscriptionConfig = {
      ...this.subscriptionConfig,
      channelOrder: [MatterSubscriptionChannelIds.MATTER],
    };

    this.decorateDevices(ctx);
  }

  /**
   * Friendly display names (device name on endpoint 1, `Endpoint 0x2` beyond)
   * and Matter addressing mirrored onto the live param instances — the shape
   * app-side subscription routing reads (`endpointId`/`clusterId`/
   * `matterAttributeId` per param), matching the classic SDK.
   */
  private decorateDevices(ctx: ESPRMNeoMatterNodeContext): void {
    for (const device of this.devices) {
      const address = this.endpoints.find(
        (e) => formatHexId(e.endpointId) === device.name
      );
      // A derived device is named by its config (`Light-EP1`): the endpoint
      // comes from its bindings and it keeps a RainMaker-style display name.
      const bound = Object.values(this.matterParamIndex).find(
        (a) => a.binding && a.deviceId === device.name
      );
      const endpointId = address?.endpointId ?? bound?.endpointId;
      let displayName = `Endpoint ${device.name}`;
      if (bound) {
        displayName =
          this.devices.length === 1 && ctx.deviceName
            ? ctx.deviceName
            : device.name;
      } else if (endpointId === EP1_ENDPOINT_ID && ctx.deviceName) {
        displayName = ctx.deviceName;
      }
      Object.assign(device, { displayName, endpointId });

      for (const param of device.params) {
        const paramAddress =
          this.matterParamIndex[`${device.name}::${param.id}`];
        if (paramAddress) {
          Object.assign(param, {
            endpointId: paramAddress.endpointId,
            clusterId: paramAddress.clusterId,
            clusterType: paramAddress.clusterType,
            matterAttributeId: paramAddress.attributeId,
            writeAsCommand: paramAddress.writeAsCommand,
            matterCommandId: paramAddress.commandId,
            rawModes: paramAddress.rawModes,
            resolver: paramAddress.resolver,
            xyColorComponent: paramAddress.xyColorComponent,
          });
        }
      }
    }
  }

  /** Matter addressing for a compiled param, when it exists. */
  getParamAddress(
    deviceId: string,
    paramId: string
  ): ESPRMNeoMatterParamAddress | undefined {
    return this.matterParamIndex[`${deviceId}::${paramId}`];
  }

  /**
   * One-shot read of every Matter-addressed param (registry-compiled or
   * mapping-bound) over the Matter fabric.
   * Updates the live param instances and returns the decoded values as
   * `{ <deviceId>: { <paramId>: value } }` — the subscription payload shape,
   * so callers can project it straight into their stores.
   */
  async refreshMatterParams(): Promise<Record<string, unknown>> {
    return matterLocalTransport.getParams({ node_id: this.nodeId }, this);
  }

  /**
   * Build a node from a derived RainMaker Neo config read back from the cloud.
   * Pass the endpoint tree (commissioning metadata or a topology walk) when
   * available for exact bindings; otherwise call rebindFromTopology() later.
   */
  static fromDerivedNodeConfig(
    config: DerivedNodeConfig,
    ctx: ESPRMNeoMatterNodeContext,
    tree?: RaisingInput
  ): ESPRMNeoMatterNode {
    const compiled = compileDerivedNodeModel(config, ctx, { tree });
    const enrichedCtx: ESPRMNeoMatterNodeContext = {
      ...ctx,
      deviceName: ctx.deviceName ?? config.info?.name,
      fwVersion: ctx.fwVersion ?? config.info?.fw_version,
      model: ctx.model ?? config.info?.model,
    };
    const node = new ESPRMNeoMatterNode(compiled.model, enrichedCtx);
    node.derivedConfig = config;
    node.matterBindings = compiled.bindings;
    // Fabric first for live local state; the shadow channel is mirrored by the
    // matter channel so values reported there (by any phone) are seen too.
    node.subscriptionConfig = {
      ...node.subscriptionConfig,
      channelOrder: [
        MatterSubscriptionChannelIds.MATTER,
        SHADOW_SUBSCRIPTION_CHANNEL_ID,
      ],
    };
    // A tree from the device's own metadata already settled the color path.
    node.derivedBindingsVerified = tree !== undefined;
    return node;
  }

  /**
   * Recompute a derived node's bindings from a freshly read endpoint tree —
   * settles whether hue/saturation ride HS attributes or the XY composite.
   * No-op for registry-compiled nodes.
   */
  rebindFromTopology(tree: RaisingInput): void {
    if (!this.derivedConfig) {
      return;
    }
    const compiled = compileDerivedNodeModel(
      this.derivedConfig,
      { nodeId: this.nodeId, groupId: this.groupId },
      { tree }
    );
    for (const key of Object.keys(this.matterParamIndex)) {
      delete this.matterParamIndex[key];
    }
    Object.assign(this.matterParamIndex, compiled.model.paramIndex);
    this.matterBindings = compiled.bindings;
    this.endpoints = compiled.model.endpoints;
    this.derivedBindingsVerified = true;
  }

  /** Builds a node from the cloud node config (`GET /config` payload). */
  static fromNodeConfig(
    payload: ESPRMNeoMatterNodeConfigPayload,
    ctx: ESPRMNeoMatterNodeContext
  ): ESPRMNeoMatterNode {
    const endpoints = parseEndpointsFromNodeConfig(payload);
    const enrichedCtx: ESPRMNeoMatterNodeContext = {
      ...ctx,
      deviceName: ctx.deviceName ?? payload.info?.name,
      fwVersion: ctx.fwVersion ?? payload.info?.fw_version,
      model: ctx.model ?? payload.info?.model,
    };
    const model = compileMatterNodeModel(endpoints, enrichedCtx);
    return new ESPRMNeoMatterNode(model, enrichedCtx);
  }

  /**
   * Builds a node from commissioning metadata (`metadata.Matter`) — the
   * fallback when the cloud config is absent (pre-first-PUT) so display never
   * hard-fails.
   */
  static fromMatterMetadata(
    matterMeta: Record<string, unknown>,
    ctx: ESPRMNeoMatterNodeContext
  ): ESPRMNeoMatterNode {
    const endpoints = parseEndpointsFromMatterMetadata(matterMeta);
    const deviceName =
      ctx.deviceName ??
      (typeof matterMeta.deviceName === "string"
        ? matterMeta.deviceName
        : undefined);
    const fwVersion =
      ctx.fwVersion ??
      (typeof matterMeta.softwareVersionString === "string"
        ? matterMeta.softwareVersionString
        : undefined);
    const model = compileMatterNodeModel(endpoints, {
      ...ctx,
      deviceName,
      fwVersion,
    });
    const node = new ESPRMNeoMatterNode(model, { ...ctx, deviceName });
    node.matterMetadata = matterMeta;
    return node;
  }
}
