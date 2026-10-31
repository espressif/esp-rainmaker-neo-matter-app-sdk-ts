/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Decoupled notification from the node registry to the Matter subscription
 * channel: "this node's matter_local transport just became available". The
 * channel uses it to re-attach a subscription whose handshake failed earlier
 * (typically the post-login race where the node is subscribed before the app
 * has hydrated the fabric session). Kept in its own module so the registry and
 * the channel do not import each other.
 */

export type Listener = (nodeId: string) => void;

const listeners = new Set<Listener>();

export function onMatterLocalTransportAvailable(
  listener: Listener
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyMatterLocalTransportAvailable(nodeId: string): void {
  for (const listener of listeners) {
    try {
      listener(nodeId);
    } catch {
      // A listener failure must not break transport bookkeeping.
    }
  }
}
