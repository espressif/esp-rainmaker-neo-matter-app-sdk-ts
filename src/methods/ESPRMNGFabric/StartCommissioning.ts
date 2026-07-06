/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPRMNGMatterBase } from "../../ESPRMNGMatterBase";
import { ESPRMNGMatterValidationError } from "../../utils/error/ESPRMNGMatterValidationError";
import {
  DEFAULT_MATTER_DEVICE_NAME,
  ESPCommissioningProgressMessages,
  MatterPostMessageTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  ESPCommissioningResponseStatus,
  type ESPCommissioningResponse,
  type ESPRMNGCommissioningFabricInfo,
  type ESPRMNGMatterConfirmRequestEventData,
  type ESPRMNGMatterNoCRequestEventData,
} from "../../types/io/input";
import {
  confirmUserNodeMappingWithRetry,
  normalizeCommissioningEventRecord,
  resolveFabricIdFromDetails,
} from "../../utils/helpers/commissioning";

const logger = new Logger("StartCommissioning");

type CommissioningState = {
  requestId: string | null;
  attestationChallenge: string | null;
  commissionNodeId: string | null;
};

/**
 * Starts Matter device commissioning.
 *
 * Platform behaviour:
 * - Native adapter runs ecosystem commissioning and emits typed events
 * - SDK performs RMNG cloud calls (initiate → verify → confirm)
 */
declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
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

async function handleRmngMatterAttestationData(
  fabric: ESPRMNGFabric,
  adapter: NonNullable<typeof ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor>,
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
    throw new ESPRMNGMatterValidationError(MatterValidationErrorCodes.MISSING_CSR);
  }

  try {
    const response = await fabric.addNodeToMatterFabric({
      requestId,
      nocsrElements,
      attestationChallenge,
      attestationSignature,
    });

    const rmngNodeId = response.node_id ?? "";
    const matterNodeId = response.matter_node_id;
    if (rmngNodeId) {
      state.commissionNodeId = rmngNodeId;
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

ESPRMNGFabric.prototype.startCommissioning = async function (
  onboardingPayload: string,
  onProgress: (progress: ESPCommissioningResponse) => void
): Promise<() => void> {
  if (!onboardingPayload?.trim()) {
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_QR_DATA
    );
  }

  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.STARTING_COMMISSIONING,
  });

  const adapter = ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor;
  if (!adapter) {
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_MATTER_COMMISSIONING_ADAPTOR
    );
  }

  const fabric = this;

  onProgress({
    status: ESPCommissioningResponseStatus.ON_PROGRESS,
    description: ESPCommissioningProgressMessages.INITIATING_ASSOCIATION,
  });

  const matterRaw = await fabric.getFabricDetails();
  const rootCa = matterRaw.root_ca ?? "";
  const ipk = matterRaw.ipk ?? "";
  if (!rootCa || !ipk) {
    throw new Error(
      "Missing required fabric details (rootCa/ipk) for commissioning"
    );
  }

  const association = await fabric.initiateNodeAssociation();
  const challenge = association.challenge;
  const requestId = association.request_id;

  if (!challenge || !requestId) {
    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.MISSING_REQUEST_ID
    );
  }

  const state: CommissioningState = {
    requestId,
    attestationChallenge: challenge,
    commissionNodeId: null,
  };

  const matterFabricId = resolveFabricIdFromDetails(fabric, matterRaw);
  const fabricInfo: ESPRMNGCommissioningFabricInfo = {
    id: fabric.groupId,
    groupId: fabric.groupId,
    name: fabric.groupName || "Matter",
    fabricId: matterFabricId,
    csrNonce: challenge,
    requestId,
    fabricDetails: matterRaw,
  };

  logger.debug("initiateNodeAssociation", {
    groupId: fabric.groupId,
    requestId,
    hasRootCa: rootCa.length > 0,
    hasIpk: ipk.length > 0,
  });

  const handleMatterEvent = (
    eventType: string,
    data:
      | ESPRMNGMatterNoCRequestEventData
      | ESPRMNGMatterConfirmRequestEventData
      | Record<string, unknown>
  ) => {
    const eventRecord = normalizeCommissioningEventRecord(
      data as Record<string, unknown>
    );

    switch (eventType) {
      case MatterPostMessageTypes.COMMISSIONING_COMPLETE: {
        const headlessConfirmed =
          eventRecord.source === "HEADLESS_JS" &&
          eventRecord.status === MatterStatusTypes.SUCCESS;
        if (!headlessConfirmed && state.requestId) {
          onProgress({
            status: ESPCommissioningResponseStatus.ON_PROGRESS,
            description: ESPCommissioningProgressMessages.CONFIRMING_NODE,
          });
          void confirmUserNodeMappingWithRetry(fabric, state.requestId)
            .then(() => {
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

        void adapter.postMessage({
          type: MatterPostMessageTypes.COMMISSIONING_CONFIRMATION_RESPONSE,
          data: { status: MatterStatusTypes.SUCCESS, deviceName },
        });
        return;
      }

      case MatterPostMessageTypes.RMNG_ATTESTATION_CHALLENGE: {
        const attestationChallenge = eventRecord.attestationChallenge as
          | string
          | undefined;
        if (attestationChallenge) {
          state.attestationChallenge = attestationChallenge;
        }
        return;
      }

      case MatterPostMessageTypes.RMNG_MATTER_ATTESTATION_DATA: {
        void handleRmngMatterAttestationData(
          fabric,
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
        throw new ESPRMNGMatterValidationError(
          MatterValidationErrorCodes.UNSUPPORTED_EVENT_TYPE
        );
    }
  };

  return adapter.startEcosystemCommissioning(
    onboardingPayload,
    fabricInfo,
    handleMatterEvent
  );
};
