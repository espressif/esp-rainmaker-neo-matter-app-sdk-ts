/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { ESPRMNeoMatterBase } from "../../ESPRMNeoMatterBase";
import { ESPRMNeoMatterValidationError } from "../../utils/error/ESPRMNeoMatterValidationError";
import { ESPRMNeoMatterCommissioningError } from "../../utils/error/ESPRMNeoMatterCommissioningError";
import {
  DEFAULT_CONFIRM_CAPABILITY,
  DEFAULT_MATTER_DEVICE_NAME,
  ESPCommissioningProgressMessages,
  MatterCommissioningErrorCodes,
  MatterPostMessageTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
  ESPRMNeoMatterNodeType,
} from "../../utils/constants";
import {
  ESPCommissioningResponseStatus,
  type ESPCommissioningResponse,
  type ESPRMNeoCommissioningFabricInfo,
  type ESPRMNeoMatterConfirmRequestEventData,
  type ESPRMNeoMatterNoCRequestEventData,
} from "../../types/io/input";
import {
  normalizeCommissioningEventRecord,
  reconcileNodeTypeWithCloud,
  resolveConfirmNodeType,
  resolveFabricIdFromDetails,
} from "../../utils/helpers/commissioning";
import { pushPureMatterNodeConfig } from "../../services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers";

const logger = new Logger("StartCommissioning");

type CommissioningState = {
  requestId: string | null;
  attestationChallenge: string | null;
  commissionNodeId: string | null;
  /** 16-hex matter_node_id from `/verify`, paired with `commissionNodeId`. */
  commissionMatterNodeId: string | null;
  /** `metadata.Matter` captured from COMMISSIONING_CONFIRMATION_REQUEST. */
  matterMetadata: Record<string, unknown> | null;
  /** Pure/hybrid signal from native's EP0 probe (`isRainmaker`). */
  isRainmakerNode: boolean;
};

/**
 * Starts Matter device commissioning.
 *
 * Platform behaviour:
 * - Native adapter runs ecosystem commissioning and emits typed events
 * - SDK performs RMNeo cloud calls (initiate → verify → confirm)
 */
declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Starts Matter device commissioning using the configured adapter.
     * @param onboardingPayload - QR code payload from the device
     * @param onProgress - Callback for progress updates
     * @returns Cleanup function to remove event listeners
     */
    startCommissioning(
      onboardingPayload: string,
      onProgress: (progress: ESPCommissioningResponse) => void
    ): Promise<() => void>;
  }
}

/**
 * Node-config write after the SDK-driven (iOS) confirm resolves. Pure Matter
 * nodes have no cloud config unless the app writes one, so the endpoint
 * topology captured from COMMISSIONING_CONFIRMATION_REQUEST is pushed to
 * `PUT /config` here, best-effort (see `pushPureMatterNodeConfig`).
 */
async function writeNodeConfigAfterConfirm(
  fabric: ESPRMNeoFabric,
  state: CommissioningState
): Promise<void> {
  if (state.isRainmakerNode || !state.matterMetadata) {
    return;
  }
  const nodeId = state.commissionNodeId?.trim();
  if (!nodeId) {
    return;
  }
  await pushPureMatterNodeConfig(fabric, nodeId, state.matterMetadata);
}

async function handleRmneoMatterAttestationData(
  fabric: ESPRMNeoFabric,
  adapter: NonNullable<
    typeof ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor
  >,
  data: Record<string, unknown>,
  state: CommissioningState,
  onProgress: (progress: ESPCommissioningResponse) => void
): Promise<void> {
  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.REQUESTING_NOC,
  });

  const requestId =
    (data.requestId as string | undefined) ?? state.requestId ?? "";
  const nocsrElements = data.nocsrElements as string | undefined;
  const attestationChallenge =
    (data.attestationChallenge as string | undefined) ??
    state.attestationChallenge ??
    "";
  const attestationSignature = data.attestationSignature as string | undefined;

  if (
    !requestId ||
    !nocsrElements ||
    !attestationChallenge ||
    !attestationSignature
  ) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_CSR
    );
  }

  try {
    const response = await fabric.addNodeToMatterFabric({
      requestId,
      nocsrElements,
      attestationChallenge,
      attestationSignature,
    });

    const rmneoNodeId = response.node_id ?? "";
    const matterNodeId = response.matter_node_id;
    if (rmneoNodeId) {
      state.commissionNodeId = rmneoNodeId;
    }
    if (matterNodeId) {
      state.commissionMatterNodeId = matterNodeId;
    }

    if (response.noc && matterNodeId) {
      await adapter.postMessage({
        type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
        data: {
          nodeNoc: response.noc,
          matterNodeId,
          requestId,
        },
      });
    }
  } catch (error) {
    const errorObj = error as Error & { description?: string };
    const description =
      errorObj.description ??
      errorObj.message ??
      ESPCommissioningProgressMessages.NOC_REQUEST_FAILED;

    await adapter.postMessage({
      type: MatterPostMessageTypes.ISSUE_NODE_NOC_RESPONSE,
      data: {
        status: MatterStatusTypes.FAILED,
        description,
        errorMessage: description,
        requestId,
      },
    });

    throw error;
  }
}

ESPRMNeoFabric.prototype.startCommissioning = async function (
  onboardingPayload: string,
  onProgress: (progress: ESPCommissioningResponse) => void
): Promise<() => void> {
  if (!onboardingPayload?.trim()) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_QR_DATA
    );
  }

  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.STARTING_COMMISSIONING,
  });

  const adapter = ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor;
  if (!adapter) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_MATTER_COMMISSIONING_ADAPTOR
    );
  }

  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.INITIATING_ASSOCIATION,
  });

  const matterRaw = await this.getFabricDetails();
  const rootCa = matterRaw.root_ca ?? "";
  const ipk = matterRaw.ipk ?? "";

  if (!rootCa || !ipk) {
    throw new ESPRMNeoMatterCommissioningError(
      MatterCommissioningErrorCodes.MISSING_FABRIC_CREDENTIALS
    );
  }

  const association = await this.initiateNodeAssociation();
  const challenge = association.challenge;
  const requestId = association.request_id;

  if (!challenge || !requestId) {
    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.MISSING_REQUEST_ID
    );
  }

  const state: CommissioningState = {
    requestId,
    attestationChallenge: challenge,
    commissionNodeId: null,
    commissionMatterNodeId: null,
    matterMetadata: null,
    isRainmakerNode: false,
  };

  const matterFabricId = resolveFabricIdFromDetails(this, matterRaw);
  const fabricInfo: ESPRMNeoCommissioningFabricInfo = {
    id: this.groupId,
    groupId: this.groupId,
    name: this.groupName || "Matter",
    fabricId: matterFabricId,
    csrNonce: challenge,
    requestId,
    fabricDetails: matterRaw,
  };

  // The challenge is handed to native as `csrNonce` on this object. Everything the
  // app sees at step 10 as `hasCsrNonce=true` originates here.
  logger.debug("initiateNodeAssociation", {
    groupId: this.groupId,
    requestId,
    hasRootCa: rootCa.length > 0,
    hasIpk: ipk.length > 0,
  });

  const handleMatterEvent = (
    eventType: string,
    data:
      | ESPRMNeoMatterNoCRequestEventData
      | ESPRMNeoMatterConfirmRequestEventData
      | Record<string, unknown>
  ) => {
    const eventRecord = normalizeCommissioningEventRecord(
      data as Record<string, unknown>
    );

    // On Android the native adaptor filters most of these out before they reach
    // here — HeadlessJS owns the cloud calls. On iOS they all land and the SDK
    // makes the calls itself, which is the one place the two platforms differ.
    switch (eventType) {
      case MatterPostMessageTypes.COMMISSIONING_COMPLETE: {
        const headlessConfirmed =
          eventRecord.source === "HEADLESS_JS" &&
          eventRecord.status === MatterStatusTypes.SUCCESS;
        // Already confirmed by HeadlessJS; only the terminal event is still owed.
        if (headlessConfirmed) {
          onProgress({
            status: ESPCommissioningResponseStatus.SUCCESS,
            description: ESPCommissioningProgressMessages.NODE_CONFIRMED,
          });
          return;
        }
        if (state.requestId) {
          onProgress({
            status: ESPCommissioningResponseStatus.ON_PROGRESS,
            description: ESPCommissioningProgressMessages.CONFIRMING_NODE,
          });
          // Pure Matter tags the node explicitly; a hybrid sends no
          // capabilities and lets the cloud classify from the verify record
          // (node_id != matter_node_id) — matching the Android headless path.
          const confirmParams = state.isRainmakerNode
            ? { requestId: state.requestId }
            : {
                requestId: state.requestId,
                capabilities: [DEFAULT_CONFIRM_CAPABILITY],
              };
          void this.confirmUserNodeMappingWithRetry(confirmParams)
            .then(async () => {
              await writeNodeConfigAfterConfirm(this, state);
              onProgress({
                status: ESPCommissioningResponseStatus.SUCCESS,
                description: ESPCommissioningProgressMessages.NODE_CONFIRMED,
              });
            })
            .catch((error) => {
              logger.error("confirmUserNodeMapping failed", error);
              onProgress({
                status: ESPCommissioningResponseStatus.FAILED,
                description:
                  ESPCommissioningProgressMessages.NODE_CONFIRMATION_FAILED,
              });
            });
        }
        return;
      }

      case MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_REQUEST: {
        onProgress({
          status: ESPCommissioningResponseStatus.ON_PROGRESS,
          description: ESPCommissioningProgressMessages.CONFIRMING_NODE,
        });

        const metadata = eventRecord.metadata as
          | Record<string, unknown>
          | undefined;
        const matterMeta =
          (metadata?.Matter as Record<string, unknown> | undefined) ?? {};
        const deviceName =
          (eventRecord.deviceName as string | undefined) ??
          (matterMeta.deviceName as string | undefined) ??
          DEFAULT_MATTER_DEVICE_NAME;

        // Retain the endpoint topology and the pure/hybrid signal for the
        // post-confirm node-config write (pure nodes have no cloud config
        // otherwise) and for the confirm body shape.
        if (Object.keys(matterMeta).length > 0) {
          state.matterMetadata = matterMeta;
        }
        // Single definition of pure-vs-hybrid lives in resolveConfirmNodeType,
        // then the cloud's own ids get the final say (mirror firmware exposes no
        // RainMaker cluster, so the probe alone calls it pure).
        state.isRainmakerNode =
          reconcileNodeTypeWithCloud(
            resolveConfirmNodeType(
              { metadata: { Matter: matterMeta } },
              typeof eventRecord.rainmakerNodeId === "string"
                ? eventRecord.rainmakerNodeId
                : undefined
            ),
            state.commissionNodeId ?? undefined,
            state.commissionMatterNodeId ?? undefined
          ) === ESPRMNeoMatterNodeType.rmneoMatter;

        void adapter.postMessage({
          type: MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_RESPONSE,
          data: {
            status: MatterStatusTypes.SUCCESS,
            deviceName,
            // Cloud id from /verify. iOS echoes it back as `neoNodeId` on
            // COMMISSIONING_COMPLETE; the app keys its timezone push off it,
            // because the cluster-derived rmNodeId is blank on mirror hybrids.
            neoNodeId: state.commissionNodeId ?? "",
            // The reconciled verdict above, not native's endpoint-0 probe.
            isRainmakerNode: state.isRainmakerNode,
          },
        });
        return;
      }

      case MatterPostMessageTypes.RMNEO_ATTESTATION_CHALLENGE: {
        const attestationChallenge = eventRecord.attestationChallenge as
          | string
          | undefined;
        if (attestationChallenge) {
          state.attestationChallenge = attestationChallenge;
        }
        return;
      }

      case MatterPostMessageTypes.RMNEO_MATTER_ATTESTATION_DATA: {
        void handleRmneoMatterAttestationData(
          this,
          adapter,
          eventRecord,
          state,
          onProgress
        ).catch((error) => {
          logger.error("addNodeToMatterFabric failed", error);
        });
        return;
      }

      default:
        throw new ESPRMNeoMatterValidationError(
          MatterValidationErrorCodes.UNSUPPORTED_EVENT_TYPE
        );
    }
  };

  // Native emits no progress of its own, so this covers the whole run.
  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.COMMISSIONING_IN_PROGRESS,
  });

  return adapter.startEcosystemCommissioning(
    onboardingPayload,
    fabricInfo,
    handleMatterEvent
  );
};
