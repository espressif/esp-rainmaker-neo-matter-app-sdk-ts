/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Side-effect imports for the commissioning methods.
 *
 * Each module augments a base-SDK prototype (ESPRMNeoUser, ESPRMNeoGroup) or the
 * Matter classes declared here. They export nothing, so importing for the side
 * effect is the only way the methods come into existence at runtime — dropping
 * a line here silently removes a method from the public API.
 */

// Group → fabric promotion, the entry to commissioning.
import "./ESPRMNeoGroup/ConvertToFabric";

// User-level fabric lookup and creation.
import "./ESPRMNeoUser/GetGroups";
import "./ESPRMNeoUser/CreateNewFabric";
import "./ESPRMNeoUser/GetFabricById";
import "./ESPRMNeoUser/GetFabricByName";
import "./ESPRMNeoUser/PrepareFabricForMatterCommissioning";

// Fabric commissioning: node association, attestation, certificates, confirm.
import "./ESPRMNeoFabric/GetFabricDetails";
import "./ESPRMNeoFabric/GetCSRNonce";
import "./ESPRMNeoFabric/IssueUserNoC";
import "./ESPRMNeoFabric/IssueNodeNoC";
import "./ESPRMNeoFabric/AddNodeToMatterFabric";
import "./ESPRMNeoFabric/VerifyNodeAssociation";
import "./ESPRMNeoFabric/ConfirmUserNodeMapping";
import "./ESPRMNeoFabric/ConfirmUserNodeMappingWithRetry";
import "./ESPRMNeoFabric/SetNodeConfig";
import "./ESPRMNeoFabric/GetNodesWithDetails";
import "./ESPRMNeoFabric/StartCommissioning";

// Commissioning-request confirm.
import "./ESPRMNeoMatterCommissioningRequest/ConfirmMatterNodeCommissioning";
