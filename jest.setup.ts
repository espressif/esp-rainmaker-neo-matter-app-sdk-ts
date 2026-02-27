import { config } from "dotenv";
import { resolve } from "path";

// Load environment variables for tests from an optional .env.test file.
config({ path: resolve(__dirname, ".env.test") });

if (typeof globalThis.TextEncoder === "undefined") {
  const { TextEncoder, TextDecoder } = require("util");
  globalThis.TextEncoder = TextEncoder;
  globalThis.TextDecoder = TextDecoder as any;
}

// Polyfill fetch for jsdom environments (jsdom strips Node globals)
if (typeof globalThis.fetch === "undefined") {
  require("whatwg-fetch");
}

const nodeCrypto = require("crypto");
if (typeof (globalThis.crypto as any)?.createHash !== "function") {
  (globalThis as any).crypto = globalThis.crypto || {};
  (globalThis.crypto as any).createHash = nodeCrypto.createHash.bind(nodeCrypto);
  (globalThis.crypto as any).createHmac = nodeCrypto.createHmac.bind(nodeCrypto);
  if (!globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues = nodeCrypto.webcrypto.getRandomValues.bind(
      nodeCrypto.webcrypto
    );
  }
}

