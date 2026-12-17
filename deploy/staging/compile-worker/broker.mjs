import https from "node:https";
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile, chmod } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encryptStateSnapshot, decryptStateSnapshot } from "./state-crypto.mjs";
import {
  decodePdf,
  publicJobView,
  validateJobPayload,
  ProtocolError,
} from "./protocol.mjs";

const DATA_DIR = process.env.BROKER_DATA_DIR || "/var/lib/overleaf-broker";
const STATE_FILE = path.join(DATA_DIR, "state.enc.json");
const HOST = process.env.BROKER_HOST || "0.0.0.0";
const PORT = Number(process.env.BROKER_PORT || 8090);
const CLIENT_CN = process.env.BROKER_CLIENT_CN || "overleaf-clsi";
const WORKER_CN = process.env.BROKER_WORKER_CN || "overleaf-compile-worker";
const MAX_BODY_BYTES = 48 * 1024 * 1024;
const REQUESTED_MAX_QUEUE = Number(process.env.BROKER_MAX_QUEUE || 1);
const MAX_QUEUE = Number.isFinite(REQUESTED_MAX_QUEUE)
  ? Math.max(1, Math.min(5, REQUESTED_MAX_QUEUE))
  : 1;
const MAX_RETAINED_TERMINAL = 2;
const LEASE_MS = Number(process.env.BROKER_LEASE_MS || 60_000);
const JOB_TTL_MS = Number(process.env.BROKER_JOB_TTL_MS || 24 * 60 * 60 * 1000);

let state = { jobs: {} };
let stateKey;
let persistChain = Promise.resolve();

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": body.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

function sendError(res, status, code, message) {
  sendJson(res, status, { error: { code, message } });
}

async function readJson(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes)
      throw new ProtocolError(
        "REQUEST_TOO_LARGE",
        "Request body exceeds limit",
      );
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ProtocolError("INVALID_JSON", "Request body is not valid JSON");
  }
}

async function persist() {
  const snapshot = encryptStateSnapshot(JSON.stringify(state), stateKey);
  persistChain = persistChain.then(async () => {
    const temp = path.join(DATA_DIR, ".state-" + randomUUID() + ".tmp");
    await writeFile(temp, snapshot, { mode: 0o600, flag: "wx" });
    await chmod(temp, 0o600);
    await rename(temp, STATE_FILE);
  });
  return persistChain;
}

async function loadState() {
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await chmod(DATA_DIR, 0o700);
  try {
    state = JSON.parse(
      decryptStateSnapshot(await readFile(STATE_FILE, "utf8"), stateKey),
    );
    if (!state || typeof state.jobs !== "object" || Array.isArray(state.jobs)) {
      throw new Error("invalid broker state");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    state = { jobs: {} };
  }
  let reset = false;
  for (const job of Object.values(state.jobs)) {
    if (job.state === "running") {
      job.state = "queued";
      job.leaseToken = null;
      job.leaseUntil = 0;
      job.updatedAt = new Date().toISOString();
      reset = true;
    }
  }
  if (reset) await persist();
}

function peerRole(req) {
  if (!req.socket.authorized) return null;
  const cn = req.socket.getPeerCertificate()?.subject?.CN;
  if (cn === CLIENT_CN) return "client";
  if (cn === WORKER_CN) return "worker";
  return null;
}

function scopeMatches(req, job) {
  const scope = {
    tenantId: req.headers["x-overleaf-tenant-id"],
    userId: req.headers["x-overleaf-user-id"],
    projectId: req.headers["x-overleaf-project-id"],
  };
  return Boolean(
    scope.tenantId &&
    scope.userId &&
    scope.projectId &&
    scope.tenantId === job.request.tenantId &&
    scope.userId === job.request.userId &&
    scope.projectId === job.request.projectId,
  );
}

function scopeMatchesPayload(req, request) {
  const scope = {
    tenantId: req.headers["x-overleaf-tenant-id"],
    userId: req.headers["x-overleaf-user-id"],
    projectId: req.headers["x-overleaf-project-id"],
  };
  return Boolean(
    scope.tenantId &&
    scope.userId &&
    scope.projectId &&
    scope.tenantId === request.tenantId &&
    scope.userId === request.userId &&
    scope.projectId === request.projectId,
  );
}

function byId(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return state.jobs[id] || null;
}

async function pruneJobHistory() {
  const now = Date.now();
  let changed = false;
  for (const [id, job] of Object.entries(state.jobs)) {
    if (
      job.expiresAt < now &&
      ["completed", "failed", "cancelled"].includes(job.state)
    ) {
      delete state.jobs[id];
      changed = true;
    }
  }
  const terminal = Object.values(state.jobs)
    .filter((job) => ["completed", "failed", "cancelled"].includes(job.state))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  while (terminal.length > MAX_RETAINED_TERMINAL) {
    const oldest = terminal.shift();
    delete state.jobs[oldest.id];
    changed = true;
  }
  if (changed) await persist();
}

async function handleClient(req, res, url) {
  if (req.method === "POST" && url.pathname === "/v1/jobs") {
    await pruneJobHistory();
    const request = validateJobPayload(await readJson(req));
    if (!scopeMatchesPayload(req, request)) {
      return sendError(
        res,
        403,
        "SCOPE_MISMATCH",
        "Authenticated scope headers do not match the job",
      );
    }
    const active = Object.values(state.jobs).filter(
      (job) => job.state === "queued" || job.state === "running",
    ).length;
    if (active >= MAX_QUEUE)
      return sendError(res, 429, "QUEUE_FULL", "Compile queue is full");
    const id = randomUUID();
    const now = new Date().toISOString();
    state.jobs[id] = {
      id,
      request,
      state: "queued",
      leaseToken: null,
      leaseUntil: 0,
      attempts: 0,
      failureCode: null,
      pdfBase64: null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      expiresAt: Date.now() + JOB_TTL_MS,
    };
    await persist();
    return sendJson(res, 202, {
      id,
      state: "queued",
      statusUrl: "/v1/jobs/" + id,
      outputUrl: "/v1/jobs/" + id + "/output.pdf",
    });
  }

  const match = url.pathname.match(
    /^\/v1\/jobs\/([0-9a-f-]{36})(?:\/(output\.pdf))?$/i,
  );
  if (!match) return sendError(res, 404, "NOT_FOUND", "Route not found");
  const job = byId(match[1]);
  if (!job || !scopeMatches(req, job))
    return sendError(res, 404, "NOT_FOUND", "Job not found");

  if (match[2] === "output.pdf" && req.method === "GET") {
    if (job.state !== "completed" || !job.pdfBase64)
      return sendError(res, 409, "OUTPUT_NOT_READY", "PDF is not ready");
    const pdf = decodePdf(job.pdfBase64);
    res.writeHead(200, {
      "content-type": "application/pdf",
      "content-length": pdf.length,
      "content-disposition": 'attachment; filename="output.pdf"',
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    return res.end(pdf);
  }
  if (!match[2] && req.method === "GET")
    return sendJson(res, 200, publicJobView(job));
  if (!match[2] && req.method === "DELETE") {
    if (job.state === "queued" || job.state === "running") {
      job.state = "cancelled";
      job.request.files = [];
      job.request.sourceBytes = 0;
      job.updatedAt = new Date().toISOString();
      await persist();
    }
    return sendJson(res, 200, publicJobView(job));
  }
  return sendError(res, 405, "METHOD_NOT_ALLOWED", "Method not allowed");
}

async function handleWorker(req, res, url) {
  if (req.method === "POST" && url.pathname === "/internal/v1/claim") {
    const claimBody = await readJson(req, 1024);
    if (
      !claimBody ||
      typeof claimBody !== "object" ||
      Array.isArray(claimBody) ||
      Object.keys(claimBody).length !== 0
    ) {
      return sendError(res, 400, "INVALID_SCHEMA", "Claim body must be empty");
    }
    const now = Date.now();
    for (const job of Object.values(state.jobs)) {
      if (job.state === "running" && job.leaseUntil < now) {
        job.state = "queued";
        job.leaseToken = null;
        job.leaseUntil = 0;
        job.updatedAt = new Date().toISOString();
      }
    }
    const job = Object.values(state.jobs)
      .filter((item) => item.state === "queued")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!job) return res.writeHead(204, { "cache-control": "no-store" }).end();
    job.state = "running";
    job.leaseToken = randomBytes(32).toString("hex");
    job.leaseUntil = now + LEASE_MS;
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    await persist();
    return sendJson(res, 200, {
      id: job.id,
      leaseToken: job.leaseToken,
      request: job.request,
    });
  }

  const match = url.pathname.match(
    /^\/internal\/v1\/jobs\/([0-9a-f-]{36})\/(heartbeat|control|complete|fail)$/i,
  );
  if (!match) return sendError(res, 404, "NOT_FOUND", "Route not found");
  const job = byId(match[1]);
  if (!job) return sendError(res, 404, "NOT_FOUND", "Job not found");

  if (match[2] === "control" && req.method === "GET") {
    const token = url.searchParams.get("leaseToken");
    if (job.state === "cancelled" && constantTimeEqual(token, job.leaseToken)) {
      return sendJson(res, 200, { state: "cancelled" });
    }
    if (
      job.state !== "running" ||
      job.leaseUntil <= Date.now() ||
      !constantTimeEqual(token, job.leaseToken)
    ) {
      return sendError(
        res,
        409,
        "LEASE_LOST",
        "Worker lease is no longer valid",
      );
    }
    return sendJson(res, 200, { state: "running" });
  }

  if (req.method !== "POST")
    return sendError(res, 405, "METHOD_NOT_ALLOWED", "Method not allowed");
  const body = await readJson(req, 90 * 1024 * 1024);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return sendError(
      res,
      400,
      "INVALID_SCHEMA",
      "Worker request body must be an object",
    );
  }
  if (
    typeof body.leaseToken !== "string" ||
    !constantTimeEqual(body.leaseToken, job.leaseToken)
  ) {
    return sendError(res, 409, "LEASE_LOST", "Worker lease is no longer valid");
  }
  if (job.state !== "running" || job.leaseUntil <= Date.now()) {
    return sendError(res, 409, "LEASE_LOST", "Worker lease is no longer valid");
  }

  if (match[2] === "heartbeat") {
    if (Object.keys(body).sort().join(",") !== "leaseToken") {
      return sendError(
        res,
        400,
        "INVALID_SCHEMA",
        "Heartbeat body has unsupported fields",
      );
    }
    job.leaseUntil = Date.now() + LEASE_MS;
    job.updatedAt = new Date().toISOString();
    await persist();
    return sendJson(res, 200, { state: "running", leaseUntil: job.leaseUntil });
  }

  if (match[2] === "complete") {
    if (Object.keys(body).sort().join(",") !== "leaseToken,pdfBase64") {
      return sendError(
        res,
        400,
        "INVALID_SCHEMA",
        "Completion body has unsupported fields",
      );
    }
    const pdf = decodePdf(body.pdfBase64);
    job.pdfBase64 = pdf.toString("base64");
    job.request.files = [];
    job.request.sourceBytes = 0;
    job.state = "completed";
    job.failureCode = null;
    job.leaseUntil = 0;
    job.completedAt = new Date().toISOString();
    job.updatedAt = job.completedAt;
    await persist();
    return sendJson(res, 200, publicJobView(job));
  }

  if (match[2] === "fail") {
    if (
      Object.keys(body).sort().join(",") !== "failureCode,leaseToken" ||
      ![
        "COMPILE_FAILED",
        "COMPILE_TIMEOUT",
        "WORKER_RESTARTED",
        "CANCELLED",
      ].includes(body.failureCode)
    ) {
      return sendError(
        res,
        400,
        "INVALID_SCHEMA",
        "Failure code is not allowed",
      );
    }
    job.request.files = [];
    job.request.sourceBytes = 0;
    job.state = body.failureCode === "CANCELLED" ? "cancelled" : "failed";
    job.failureCode = body.failureCode;
    job.leaseUntil = 0;
    job.updatedAt = new Date().toISOString();
    await persist();
    return sendJson(res, 200, publicJobView(job));
  }
  return sendError(res, 404, "NOT_FOUND", "Route not found");
}

async function handleRequest(req, res) {
  if (!req.socket.authorized)
    return sendError(
      res,
      403,
      "CLIENT_CERT_REQUIRED",
      "A recognized mTLS client certificate is required",
    );
  const cn = req.socket.getPeerCertificate()?.subject?.CN;
  const role = cn === CLIENT_CN ? "client" : cn === WORKER_CN ? "worker" : null;
  if (!role)
    return sendError(
      res,
      403,
      "ROLE_FORBIDDEN",
      "Certificate role cannot access this route",
    );
  const url = new URL(req.url, "https://broker.invalid");
  try {
    if (role === "client" && url.pathname.startsWith("/v1/"))
      return await handleClient(req, res, url);
    if (role === "worker" && url.pathname.startsWith("/internal/"))
      return await handleWorker(req, res, url);
    return sendError(
      res,
      403,
      "ROLE_FORBIDDEN",
      "Certificate role cannot access this route",
    );
  } catch (error) {
    if (error instanceof ProtocolError)
      return sendError(res, 400, error.code, error.message);
    console.error("broker request failed:", error?.name || "Error");
    return sendError(
      res,
      500,
      "BROKER_ERROR",
      "Broker could not complete the request",
    );
  }
}

async function main() {
  const certFile = process.env.BROKER_TLS_CERT_FILE;
  const keyFile = process.env.BROKER_TLS_KEY_FILE;
  const caFile = process.env.BROKER_TLS_CA_FILE;
  const stateKeyFile = process.env.BROKER_STATE_KEY_FILE;
  if (!certFile || !keyFile || !caFile || !stateKeyFile) {
    throw new Error("TLS files and BROKER_STATE_KEY_FILE are required");
  }
  const keyHex = (await readFile(stateKeyFile, "utf8")).trim();
  if (!/^[0-9a-f]{64}$/i.test(keyHex)) {
    throw new Error(
      "Broker state key must be 32 bytes encoded as 64 hex characters",
    );
  }
  stateKey = Buffer.from(keyHex, "hex");
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await chmod(DATA_DIR, 0o700);
  await loadState();
  const server = https.createServer(
    {
      cert: await readFile(certFile),
      key: await readFile(keyFile),
      ca: await readFile(caFile),
      requestCert: true,
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
    },
    handleRequest,
  );
  server.requestTimeout = 30_000;
  server.headersTimeout = 35_000;
  server.keepAliveTimeout = 5_000;
  server.listen(PORT, HOST, () =>
    console.log("compile broker listening on private mTLS endpoint"),
  );
}

const thisFile = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (thisFile && fileURLToPath(import.meta.url) === thisFile) {
  main().catch((error) => {
    console.error(
      "compile broker startup failed:",
      error?.message || "configuration error",
    );
    process.exitCode = 1;
  });
}
