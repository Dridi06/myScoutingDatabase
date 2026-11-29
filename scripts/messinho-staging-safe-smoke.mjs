#!/usr/bin/env node

/**
 * Read-only live smoke test for the dedicated MESSINHO Staging service.
 *
 * GET /api/health performs only the server's documented read probe.
 * POST /api/agent/chat deliberately omits Authorization; the route must
 * reject it with 401 before any conversation/message database operation.
 * No test account, token, secrets, or database writes are used.
 */

const EXPECTED_HOST = "myscoutingdatabase-messinho-staging.onrender.com";
const configuredBase = process.env.MESSINHO_STAGING_URL || `https://${EXPECTED_HOST}`;
const base = new URL(configuredBase);

if (base.protocol !== "https:" || base.hostname !== EXPECTED_HOST || base.pathname !== "/") {
  throw new Error("Refusing to contact a host other than the exact MESSINHO Staging service.");
}

async function request(path, options = {}) {
  return fetch(new URL(path, base), {
    ...options,
    signal: AbortSignal.timeout(15_000),
  });
}

const healthResponse = await request("/api/health");
const health = await healthResponse.json().catch(() => null);
if (!healthResponse.ok || health?.ok !== true || health?.dependencies?.database !== "ok") {
  throw new Error(`Staging health failed (HTTP ${healthResponse.status}): ${JSON.stringify(health)}`);
}
if (health.dependencies.authentication !== "ready") {
  throw new Error("Staging authentication dependency is not ready.");
}

const chatResponse = await request("/api/agent/chat", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ message: "MESSINHO staging auth-boundary smoke test" }),
});
const chatBody = await chatResponse.json().catch(() => null);
if (chatResponse.status !== 401) {
  throw new Error(
    `Unauthenticated chat route must return HTTP 401; received ${chatResponse.status}: ${JSON.stringify(chatBody)}`,
  );
}

console.log(JSON.stringify({
  status: "passed",
  target: EXPECTED_HOST,
  health: {
    http_status: healthResponse.status,
    database: health.dependencies.database,
    authentication: health.dependencies.authentication,
    messinho_core: health.dependencies.messinhoCore,
    local_model_status: health.dependencies.localModelStatus,
    external_research: health.dependencies.externalResearch,
  },
  chat_route: {
    http_status: chatResponse.status,
    unauthenticated_request_rejected: true,
    database_mutation_attempted: false,
  },
  authenticated_model_generation: "not_tested",
}, null, 2));
