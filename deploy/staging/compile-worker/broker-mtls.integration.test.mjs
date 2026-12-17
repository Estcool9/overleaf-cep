import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import https from "node:https";
import { fileURLToPath } from "node:url";
import { createBrokerClient } from "./broker-client.mjs";
import { MAX_PDF_BYTES } from "./protocol.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const brokerPath = path.join(here, "broker.mjs");
const markerA = "AGENT2_SOURCE_SECRET_ALPHA_7c9f";
const markerB = "AGENT2_SOURCE_SECRET_BETA_83a1";
const LEASE_MS = 5_000;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let root;
let caOne;
let caTwo;
let serverCertificate;
let serverKey;
let clsiCertificate;
let clsiKey;
let workerCertificate;
let workerKey;
let wrongRoleCertificate;
let wrongRoleKey;
let expiredCertificate;
let expiredKey;
let wrongEkuCertificate;
let wrongEkuKey;
let unknownCaCertificate;
let unknownCaKey;
let port;
let broker;
let brokerExit;
let brokerStderr = "";
let stateKeyFile;
let clsi;
let worker;
let dataDir;

function openssl(args, cwd = root) {
  return execFileSync("openssl", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}

function createCa(name) {
  const directory = path.join(root, name);
  mkdirSync(directory, { recursive: true });
  const key = path.join(directory, "ca.key");
  const cert = path.join(directory, "ca.crt");
  openssl([
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    key,
    "-out",
    cert,
    "-days",
    "4",
    "-subj",
    "/CN=" + name,
    "-addext",
    "basicConstraints=critical,CA:TRUE",
    "-addext",
    "keyUsage=critical,keyCertSign,cRLSign",
    "-addext",
    "subjectKeyIdentifier=hash",
  ]);
  return { directory, key, cert };
}

function createLeaf(ca, name, commonName, usage) {
  const key = path.join(root, name + ".key");
  const csr = path.join(root, name + ".csr");
  const cert = path.join(root, name + ".crt");
  const ext = path.join(root, name + ".ext");
  openssl([
    "req",
    "-new",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    key,
    "-out",
    csr,
    "-subj",
    "/CN=" + commonName,
  ]);
  const extensions = [
    "basicConstraints=critical,CA:FALSE",
    "keyUsage=critical,digitalSignature,keyEncipherment",
    "extendedKeyUsage=" + usage,
    "subjectKeyIdentifier=hash",
    "authorityKeyIdentifier=keyid,issuer",
  ];
  if (usage === "serverAuth")
    extensions.push("subjectAltName=DNS:localhost,IP:127.0.0.1");
  writeFileSync(ext, extensions.join("\n") + "\n");
  openssl([
    "x509",
    "-req",
    "-in",
    csr,
    "-CA",
    ca.cert,
    "-CAkey",
    ca.key,
    "-CAcreateserial",
    "-out",
    cert,
    "-days",
    "3",
    "-sha256",
    "-extfile",
    ext,
  ]);
  return { key, cert };
}

function opensslTime(offsetMs) {
  return new Date(Date.now() + offsetMs)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "")
    .replace(/\.\d{3}Z$/, "Z");
}

function createExpiredClient(ca) {
  const key = path.join(root, "expired-client.key");
  const csr = path.join(root, "expired-client.csr");
  const cert = path.join(root, "expired-client.crt");
  const caConfig = path.join(ca.directory, "ca.cnf");
  const newCerts = path.join(ca.directory, "newcerts");
  mkdirSync(newCerts, { recursive: true });
  writeFileSync(path.join(ca.directory, "index.txt"), "");
  writeFileSync(path.join(ca.directory, "serial"), "1000\n");
  writeFileSync(
    caConfig,
    [
      "[ ca ]",
      "default_ca = CA_default",
      "[ CA_default ]",
      "dir = " + ca.directory,
      "database = $dir/index.txt",
      "new_certs_dir = $dir/newcerts",
      "certificate = $dir/ca.crt",
      "private_key = $dir/ca.key",
      "serial = $dir/serial",
      "default_md = sha256",
      "default_days = 4",
      "policy = policy_any",
      "x509_extensions = client_cert",
      "unique_subject = no",
      "[ policy_any ]",
      "commonName = supplied",
      "[ client_cert ]",
      "basicConstraints = critical,CA:FALSE",
      "keyUsage = critical,digitalSignature,keyEncipherment",
      "extendedKeyUsage = clientAuth",
      "subjectKeyIdentifier = hash",
      "authorityKeyIdentifier = keyid,issuer",
      "",
    ].join("\n"),
  );
  openssl([
    "req",
    "-new",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    key,
    "-out",
    csr,
    "-subj",
    "/CN=overleaf-clsi",
  ]);
  openssl([
    "ca",
    "-batch",
    "-notext",
    "-config",
    caConfig,
    "-in",
    csr,
    "-out",
    cert,
    "-startdate",
    opensslTime(-72 * 60 * 60 * 1000),
    "-enddate",
    opensslTime(-48 * 60 * 60 * 1000),
    "-extensions",
    "client_cert",
  ]);
  return { key, cert };
}

function clientFor(
  portNumber,
  certificate,
  key,
  caFile = caOne.cert,
  timeoutMs = 2_000,
) {
  return createBrokerClient({
    brokerUrl: "https://127.0.0.1:" + portNumber,
    caFile,
    certFile: certificate,
    keyFile: key,
    timeoutMs,
  });
}

function scopedClient(client, scope) {
  return (method, route, payload = undefined) =>
    client(method, route, payload, {
      "x-overleaf-tenant-id": scope.tenantId,
      "x-overleaf-user-id": scope.userId,
      "x-overleaf-project-id": scope.projectId,
    });
}

function basePayload(scope, text) {
  return {
    version: 1,
    tenantId: scope.tenantId,
    userId: scope.userId,
    projectId: scope.projectId,
    buildId: randomUUID(),
    compiler: "pdflatex",
    rootResourcePath: "main.tex",
    files: [
      {
        path: "main.tex",
        contentBase64: Buffer.from(
          "\\documentclass{article}\\begin{document}" +
            text +
            "\\end{document}",
        ).toString("base64"),
      },
    ],
  };
}

async function rawRequestWithoutClientCertificate() {
  return await new Promise((resolve, reject) => {
    const request = https.request(
      {
        hostname: "127.0.0.1",
        port,
        path: "/v1/jobs",
        method: "GET",
        ca: readFileSync(caOne.cert),
        minVersion: "TLSv1.2",
        rejectUnauthorized: true,
        timeout: 1_500,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            statusCode: response.statusCode,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    request.on("timeout", () =>
      request.destroy(new Error("raw request timed out")),
    );
    request.on("error", reject);
    request.end();
  });
}

async function startBroker() {
  dataDir ||= path.join(root, "broker-state");
  await mkdir(dataDir, { recursive: true });
  stateKeyFile ||= path.join(root, "broker-state-key");
  try {
    await readFile(stateKeyFile);
  } catch {
    await writeFile(stateKeyFile, randomBytes(32).toString("hex") + "\n", {
      mode: 0o600,
    });
  }
  port = await reservePort();
  broker = spawn(process.execPath, [brokerPath], {
    cwd: here,
    env: {
      ...process.env,
      BROKER_TLS_CERT_FILE: serverCertificate,
      BROKER_TLS_KEY_FILE: serverKey,
      BROKER_TLS_CA_FILE: caOne.cert,
      BROKER_STATE_KEY_FILE: stateKeyFile,
      BROKER_DATA_DIR: dataDir,
      BROKER_HOST: "127.0.0.1",
      BROKER_PORT: String(port),
      BROKER_CLIENT_CN: "overleaf-clsi",
      BROKER_WORKER_CN: "overleaf-compile-worker",
      BROKER_MAX_QUEUE: "5",
      BROKER_LEASE_MS: String(LEASE_MS),
      BROKER_JOB_TTL_MS: "60000",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("broker startup timed out: " + stderr)),
      5_000,
    );
    broker.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (
        stdout.includes("compile broker listening on private mTLS endpoint")
      ) {
        clearTimeout(timeout);
        resolve();
      }
    });
    broker.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
      brokerStderr += chunk.toString("utf8");
    });
    broker.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    broker.once("exit", (code, signal) => {
      clearTimeout(timeout);
      reject(
        new Error(
          "broker exited before listen: code=" +
            code +
            " signal=" +
            signal +
            " stderr=" +
            stderr,
        ),
      );
    });
  });
  brokerExit = new Promise((resolve) =>
    broker.once("exit", (code, signal) => resolve({ code, signal })),
  );
  clsi = clientFor(port, clsiCertificate, clsiKey);
  worker = clientFor(port, workerCertificate, workerKey);
}

before(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "overleaf-broker-mtls-"));
  caOne = createCa("ca-one");
  caTwo = createCa("ca-two");
  const server = createLeaf(caOne, "broker-server", "localhost", "serverAuth");
  serverCertificate = server.cert;
  serverKey = server.key;
  const clsiFiles = createLeaf(
    caOne,
    "clsi-client",
    "overleaf-clsi",
    "clientAuth",
  );
  clsiCertificate = clsiFiles.cert;
  clsiKey = clsiFiles.key;
  const workerFiles = createLeaf(
    caOne,
    "worker-client",
    "overleaf-compile-worker",
    "clientAuth",
  );
  workerCertificate = workerFiles.cert;
  workerKey = workerFiles.key;
  const wrongRole = createLeaf(
    caOne,
    "wrong-role-client",
    "overleaf-unrecognized",
    "clientAuth",
  );
  wrongRoleCertificate = wrongRole.cert;
  wrongRoleKey = wrongRole.key;
  const badEku = createLeaf(
    caOne,
    "wrong-eku-client",
    "overleaf-clsi",
    "serverAuth",
  );
  wrongEkuCertificate = badEku.cert;
  wrongEkuKey = badEku.key;
  const unknown = createLeaf(
    caTwo,
    "unknown-ca-client",
    "overleaf-clsi",
    "clientAuth",
  );
  unknownCaCertificate = unknown.cert;
  unknownCaKey = unknown.key;
  const expired = createExpiredClient(caOne);
  expiredCertificate = expired.cert;
  expiredKey = expired.key;
  await startBroker();
});

after(async () => {
  if (broker && broker.exitCode === null) {
    broker.kill("SIGTERM");
    await brokerExit;
  }
  if (root) await rm(root, { recursive: true, force: true });
});

test("valid CLSI mTLS submits, worker claims, completes and returns only a scoped PDF", async () => {
  const scope = {
    tenantId: "tenant-alpha",
    userId: "user-alpha",
    projectId: "project-alpha",
  };
  const client = scopedClient(clsi, scope);
  const payload = basePayload(scope, markerA);
  const submit = await client("POST", "/v1/jobs", payload);
  assert.equal(submit.statusCode, 202);
  const id = submit.data.id;
  assert.match(id, /^[0-9a-f-]{36}$/);

  const snapshotBeforeClaim = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  const encodedSource = payload.files[0].contentBase64;
  assert.ok(!snapshotBeforeClaim.includes(markerA));
  assert.ok(!snapshotBeforeClaim.includes(encodedSource));

  const publicStatus = await client("GET", "/v1/jobs/" + id);
  assert.equal(publicStatus.statusCode, 200);
  assert.equal(publicStatus.data.state, "queued");
  assert.equal(Object.hasOwn(publicStatus.data, "files"), false);
  assert.equal(JSON.stringify(publicStatus.data).includes(markerA), false);

  const otherScopeClient = scopedClient(clsi, {
    tenantId: scope.tenantId,
    userId: "different-user",
    projectId: scope.projectId,
  });
  await assert.rejects(
    otherScopeClient("GET", "/v1/jobs/" + id),
    (error) => error.statusCode === 404 && error.code === "NOT_FOUND",
  );

  const claim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(claim.statusCode, 200);
  assert.equal(claim.data.id, id);
  assert.equal(
    claim.data.request.stopOnFirstError,
    false,
    "omitted v1 field must normalize to the Overleaf default",
  );
  const claimedText = Buffer.from(
    claim.data.request.files[0].contentBase64,
    "base64",
  ).toString("utf8");
  assert.ok(claimedText.includes(markerA));

  const pdf = Buffer.from("%PDF-1.7\nPDF_PRIVATE_ALPHA_91aa\n%%EOF\n");
  const completed = await worker(
    "POST",
    "/internal/v1/jobs/" + id + "/complete",
    {
      leaseToken: claim.data.leaseToken,
      pdfBase64: pdf.toString("base64"),
    },
  );
  assert.equal(completed.statusCode, 200);
  assert.equal(completed.data.state, "completed");

  const output = await client("GET", "/v1/jobs/" + id + "/output.pdf");
  assert.equal(output.statusCode, 200);
  assert.deepEqual(output.bytes, pdf);

  const encryptedAfter = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  assert.ok(!encryptedAfter.includes(markerA));
  assert.ok(!encryptedAfter.includes(pdf.toString("base64")));
  assert.equal(
    JSON.stringify(publicStatus.data).includes("PDF_PRIVATE_ALPHA_91aa"),
    false,
  );
});

test("HTTPS v1 preserves both Overleaf stopOnFirstError modes through claim", async () => {
  const scope = {
    tenantId: "tenant-error-mode",
    userId: "user-error-mode",
    projectId: "project-error-mode",
  };
  const client = scopedClient(clsi, scope);

  for (const stopOnFirstError of [false, true]) {
    const payload = {
      ...basePayload(scope, "mode-" + stopOnFirstError),
      stopOnFirstError,
    };
    const submitted = await client("POST", "/v1/jobs", payload);
    assert.equal(submitted.statusCode, 202);

    const claimed = await worker("POST", "/internal/v1/claim", {});
    assert.equal(claimed.data.id, submitted.data.id);
    assert.equal(claimed.data.request.stopOnFirstError, stopOnFirstError);

    const pdf = Buffer.from(
      "%PDF-1.7\nSTOP_ON_FIRST_ERROR_" + stopOnFirstError + "\n%%EOF\n",
    );
    const completed = await worker(
      "POST",
      "/internal/v1/jobs/" + claimed.data.id + "/complete",
      {
        leaseToken: claimed.data.leaseToken,
        pdfBase64: pdf.toString("base64"),
      },
    );
    assert.equal(completed.statusCode, 200);
    assert.equal(completed.data.state, "completed");
  }
});

test("two jobs remain separated by tenant/user/project scope and encrypted state", async () => {
  const scopeA = {
    tenantId: "tenant-a",
    userId: "user-a",
    projectId: "project-a",
  };
  const scopeB = {
    tenantId: "tenant-b",
    userId: "user-b",
    projectId: "project-b",
  };
  const clientA = scopedClient(clsi, scopeA);
  const clientB = scopedClient(clsi, scopeB);
  const payloadA = basePayload(scopeA, markerA);
  const payloadB = basePayload(scopeB, markerB);

  const a = await clientA("POST", "/v1/jobs", payloadA);
  const b = await clientB("POST", "/v1/jobs", payloadB);
  assert.equal(a.statusCode, 202);
  assert.equal(b.statusCode, 202);
  assert.notEqual(a.data.id, b.data.id);

  const claimA = await worker("POST", "/internal/v1/claim", {});
  assert.equal(claimA.data.id, a.data.id);
  const textA = Buffer.from(
    claimA.data.request.files[0].contentBase64,
    "base64",
  ).toString("utf8");
  assert.ok(textA.includes(markerA));
  assert.ok(!textA.includes(markerB));
  const pdfA = Buffer.from("%PDF-1.7\nPDF_ALPHA_A\n%%EOF\n");
  await worker("POST", "/internal/v1/jobs/" + a.data.id + "/complete", {
    leaseToken: claimA.data.leaseToken,
    pdfBase64: pdfA.toString("base64"),
  });

  const claimB = await worker("POST", "/internal/v1/claim", {});
  assert.equal(claimB.data.id, b.data.id);
  const textB = Buffer.from(
    claimB.data.request.files[0].contentBase64,
    "base64",
  ).toString("utf8");
  assert.ok(textB.includes(markerB));
  assert.ok(!textB.includes(markerA));
  const pdfB = Buffer.from("%PDF-1.7\nPDF_BETA_B\n%%EOF\n");
  await worker("POST", "/internal/v1/jobs/" + b.data.id + "/complete", {
    leaseToken: claimB.data.leaseToken,
    pdfBase64: pdfB.toString("base64"),
  });

  const outputA = await clientA("GET", "/v1/jobs/" + a.data.id + "/output.pdf");
  const outputB = await clientB("GET", "/v1/jobs/" + b.data.id + "/output.pdf");
  assert.deepEqual(outputA.bytes, pdfA);
  assert.deepEqual(outputB.bytes, pdfB);
  await assert.rejects(
    clientB("GET", "/v1/jobs/" + a.data.id + "/output.pdf"),
    (error) => error.statusCode === 404 && error.code === "NOT_FOUND",
  );

  const encrypted = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  assert.ok(!encrypted.includes(markerA));
  assert.ok(!encrypted.includes(markerB));
  assert.ok(!encrypted.includes(payloadA.files[0].contentBase64));
  assert.ok(!encrypted.includes(payloadB.files[0].contentBase64));
  assert.ok(!encrypted.includes(pdfA.toString("base64")));
  assert.ok(!encrypted.includes(pdfB.toString("base64")));
});

test("broker enforces exact job schema, safe paths and per-file source limit over HTTPS", async () => {
  const scope = {
    tenantId: "tenant-schema",
    userId: "user-schema",
    projectId: "project-schema",
  };
  const client = scopedClient(clsi, scope);
  const valid = basePayload(scope, "schema-check");

  for (const value of ["false", "true", 0, 1, null, [], {}]) {
    await assert.rejects(
      client("POST", "/v1/jobs", {
        ...valid,
        stopOnFirstError: value,
      }),
      (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
      "accepted stopOnFirstError=" + JSON.stringify(value),
    );
  }

  const extra = { ...valid, arbitraryCommand: ["sh", "-c", "id"] };
  await assert.rejects(
    client("POST", "/v1/jobs", extra),
    (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
  );

  const traversal = basePayload(scope, "traversal");
  traversal.rootResourcePath = "../secret.tex";
  traversal.files[0].path = "../secret.tex";
  await assert.rejects(
    client("POST", "/v1/jobs", traversal),
    (error) => error.statusCode === 400 && error.code === "INVALID_PATH",
  );

  const overLimit = basePayload(scope, "oversized");
  overLimit.files[0].contentBase64 = Buffer.alloc(
    8 * 1024 * 1024 + 1,
    0x41,
  ).toString("base64");
  let sizeError;
  await assert.rejects(client("POST", "/v1/jobs", overLimit), (error) => {
    sizeError = error;
    return true;
  });
  assert.equal(sizeError.statusCode, 400, "broker stderr: " + brokerStderr);
  assert.equal(
    sizeError.code,
    "RESOURCE_TOO_LARGE",
    "broker stderr: " + brokerStderr,
  );
});

test("broker rejects absent, unknown-CA, expired and invalid-EKU client certificates", async () => {
  await assert.rejects(rawRequestWithoutClientCertificate(), (error) =>
    Boolean(error),
  );

  // Prove each generated fixture has the intended single property before using
  // the failed TLS handshake as the broker assertion.
  assert.match(
    openssl([
      "verify",
      "-purpose",
      "sslclient",
      "-CAfile",
      caTwo.cert,
      unknownCaCertificate,
    ]),
    /: OK\s*$/,
  );
  assert.throws(() =>
    openssl([
      "verify",
      "-purpose",
      "sslclient",
      "-CAfile",
      caOne.cert,
      unknownCaCertificate,
    ]),
  );
  assert.throws(() =>
    openssl(["x509", "-in", expiredCertificate, "-noout", "-checkend", "0"]),
  );
  assert.throws(() =>
    openssl([
      "verify",
      "-purpose",
      "sslclient",
      "-CAfile",
      caOne.cert,
      expiredCertificate,
    ]),
  );
  assert.throws(() =>
    openssl([
      "verify",
      "-purpose",
      "sslclient",
      "-CAfile",
      caOne.cert,
      wrongEkuCertificate,
    ]),
  );
  assert.match(
    openssl([
      "verify",
      "-purpose",
      "sslclient",
      "-CAfile",
      caOne.cert,
      wrongRoleCertificate,
    ]),
    /: OK\s*$/,
  );

  const unknownCa = clientFor(port, unknownCaCertificate, unknownCaKey);
  await assert.rejects(
    unknownCa("GET", "/v1/jobs/123e4567-e89b-42d3-a456-426614174000"),
  );

  const expired = clientFor(port, expiredCertificate, expiredKey);
  await assert.rejects(
    expired("GET", "/v1/jobs/123e4567-e89b-42d3-a456-426614174000"),
  );

  const invalidEku = clientFor(port, wrongEkuCertificate, wrongEkuKey);
  await assert.rejects(
    invalidEku("GET", "/v1/jobs/123e4567-e89b-42d3-a456-426614174000"),
  );
});

test("broker rejects wrong certificate roles and mismatched authenticated scope", async () => {
  const wrongRole = clientFor(port, wrongRoleCertificate, wrongRoleKey);
  await assert.rejects(
    wrongRole(
      "POST",
      "/v1/jobs",
      basePayload(
        {
          tenantId: "tenant-role",
          userId: "user-role",
          projectId: "project-role",
        },
        "wrong-role",
      ),
    ),
    (error) => error.statusCode === 403 && error.code === "ROLE_FORBIDDEN",
  );

  const scope = {
    tenantId: "tenant-scope",
    userId: "user-scope",
    projectId: "project-scope",
  };
  const scopeHeaders = {
    "x-overleaf-tenant-id": scope.tenantId,
    "x-overleaf-user-id": scope.userId,
    "x-overleaf-project-id": scope.projectId,
  };
  for (const [header, value] of [
    ["x-overleaf-tenant-id", "different-tenant"],
    ["x-overleaf-user-id", "different-user"],
    ["x-overleaf-project-id", "different-project"],
  ]) {
    await assert.rejects(
      clsi("POST", "/v1/jobs", basePayload(scope, "scope-mismatch-" + header), {
        ...scopeHeaders,
        [header]: value,
      }),
      (error) => error.statusCode === 403 && error.code === "SCOPE_MISMATCH",
    );
  }

  await assert.rejects(
    clsi("POST", "/internal/v1/claim", {}),
    (error) => error.statusCode === 403 && error.code === "ROLE_FORBIDDEN",
  );
  await assert.rejects(
    worker("POST", "/v1/jobs", basePayload(scope, "wrong-endpoint")),
    (error) => error.statusCode === 403 && error.code === "ROLE_FORBIDDEN",
  );
});

test("worker heartbeat, completion, failure and cancellation follow the HTTPS lease lifecycle", async () => {
  const scope = {
    tenantId: "tenant-lifecycle",
    userId: "user-lifecycle",
    projectId: "project-lifecycle",
  };
  const client = scopedClient(clsi, scope);

  const cancelledSubmit = await client(
    "POST",
    "/v1/jobs",
    basePayload(scope, markerA),
  );
  const cancelledClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(cancelledClaim.data.id, cancelledSubmit.data.id);

  const controlBefore = await worker(
    "GET",
    "/internal/v1/jobs/" +
      cancelledClaim.data.id +
      "/control?leaseToken=" +
      encodeURIComponent(cancelledClaim.data.leaseToken),
  );
  assert.equal(controlBefore.data.state, "running");

  const heartbeat = await worker(
    "POST",
    "/internal/v1/jobs/" + cancelledClaim.data.id + "/heartbeat",
    {
      leaseToken: cancelledClaim.data.leaseToken,
    },
  );
  assert.equal(heartbeat.statusCode, 200);
  assert.ok(heartbeat.data.leaseUntil > Date.now());

  await assert.rejects(
    worker(
      "POST",
      "/internal/v1/jobs/" + cancelledClaim.data.id + "/heartbeat",
      {
        leaseToken: cancelledClaim.data.leaseToken,
        extendBy: 999_999,
      },
    ),
    (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
  );

  const cancelled = await client(
    "DELETE",
    "/v1/jobs/" + cancelledSubmit.data.id,
  );
  assert.equal(cancelled.data.state, "cancelled");
  const controlAfter = await worker(
    "GET",
    "/internal/v1/jobs/" +
      cancelledClaim.data.id +
      "/control?leaseToken=" +
      encodeURIComponent(cancelledClaim.data.leaseToken),
  );
  assert.equal(controlAfter.data.state, "cancelled");
  await assert.rejects(
    worker(
      "POST",
      "/internal/v1/jobs/" + cancelledClaim.data.id + "/complete",
      {
        leaseToken: cancelledClaim.data.leaseToken,
        pdfBase64: Buffer.from("%PDF-1.7\\n%%EOF\\n").toString("base64"),
      },
    ),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );

  const failedScope = {
    tenantId: "tenant-fail",
    userId: "user-fail",
    projectId: "project-fail",
  };
  const failedClient = scopedClient(clsi, failedScope);
  const failedSubmit = await failedClient(
    "POST",
    "/v1/jobs",
    basePayload(failedScope, markerB),
  );
  const failedClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(failedClaim.data.id, failedSubmit.data.id);
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + failedClaim.data.id + "/fail", {
      leaseToken: failedClaim.data.leaseToken,
      failureCode: "RUN_ARBITRARY_COMMAND",
    }),
    (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
  );
  const failed = await worker(
    "POST",
    "/internal/v1/jobs/" + failedClaim.data.id + "/fail",
    {
      leaseToken: failedClaim.data.leaseToken,
      failureCode: "COMPILE_FAILED",
    },
  );
  assert.equal(failed.data.state, "failed");
  assert.equal(failed.data.failureCode, "COMPILE_FAILED");
  const persisted = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  assert.ok(!persisted.includes(markerB));
});

test("worker rejects malformed JSON shapes, invalid PDF base64 and PDFs above the limit", async () => {
  const scope = {
    tenantId: "tenant-pdf",
    userId: "user-pdf",
    projectId: "project-pdf",
  };
  const client = scopedClient(clsi, scope);
  const submitted = await client(
    "POST",
    "/v1/jobs",
    basePayload(scope, "pdf-check"),
  );

  await assert.rejects(
    worker("POST", "/internal/v1/claim", []),
    (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
  );

  const claim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(claim.data.id, submitted.data.id);
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + claim.data.id + "/complete", null),
    (error) => error.statusCode === 400 && error.code === "INVALID_SCHEMA",
  );
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + claim.data.id + "/complete", {
      leaseToken: claim.data.leaseToken,
      pdfBase64: "%%%not-base64%%%?",
    }),
    (error) => error.statusCode === 400 && error.code === "INVALID_PDF",
  );

  await worker("POST", "/internal/v1/jobs/" + claim.data.id + "/heartbeat", {
    leaseToken: claim.data.leaseToken,
  });
  const oversizedPdf = Buffer.alloc(MAX_PDF_BYTES + 1, 0x41).toString("base64");
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + claim.data.id + "/complete", {
      leaseToken: claim.data.leaseToken,
      pdfBase64: oversizedPdf,
    }),
    (error) => error.statusCode === 400 && error.code === "INVALID_PDF",
  );

  const acceptedPdf = Buffer.from(
    "%PDF-1.7\\nPDF_ACCEPTED_AFTER_REJECTIONS\\n%%EOF\\n",
  );
  const completed = await worker(
    "POST",
    "/internal/v1/jobs/" + claim.data.id + "/complete",
    {
      leaseToken: claim.data.leaseToken,
      pdfBase64: acceptedPdf.toString("base64"),
    },
  );
  assert.equal(completed.data.state, "completed");
  const output = await client(
    "GET",
    "/v1/jobs/" + claim.data.id + "/output.pdf",
  );
  assert.deepEqual(output.bytes, acceptedPdf);
});

test("expired leases are rejected and a fresh worker claim receives a new token", async () => {
  const scope = {
    tenantId: "tenant-expired",
    userId: "user-expired",
    projectId: "project-expired",
  };
  const client = scopedClient(clsi, scope);
  const submitted = await client(
    "POST",
    "/v1/jobs",
    basePayload(scope, "lease-expiry"),
  );
  const firstClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(firstClaim.data.id, submitted.data.id);
  const wrongToken = "f".repeat(64);
  await assert.rejects(
    worker(
      "GET",
      "/internal/v1/jobs/" +
        firstClaim.data.id +
        "/control?leaseToken=" +
        wrongToken,
    ),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + firstClaim.data.id + "/heartbeat", {
      leaseToken: wrongToken,
    }),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );

  await delay(LEASE_MS + 150);
  const controlRoute =
    "/internal/v1/jobs/" +
    firstClaim.data.id +
    "/control?leaseToken=" +
    encodeURIComponent(firstClaim.data.leaseToken);
  await assert.rejects(
    worker("GET", controlRoute),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + firstClaim.data.id + "/heartbeat", {
      leaseToken: firstClaim.data.leaseToken,
    }),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + firstClaim.data.id + "/complete", {
      leaseToken: firstClaim.data.leaseToken,
      pdfBase64: Buffer.from("%PDF-1.7\\n%%EOF\\n").toString("base64"),
    }),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );
  await assert.rejects(
    worker("POST", "/internal/v1/jobs/" + firstClaim.data.id + "/fail", {
      leaseToken: firstClaim.data.leaseToken,
      failureCode: "COMPILE_FAILED",
    }),
    (error) => error.statusCode === 409 && error.code === "LEASE_LOST",
  );

  const secondClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(secondClaim.data.id, submitted.data.id);
  assert.notEqual(secondClaim.data.leaseToken, firstClaim.data.leaseToken);
  const completed = await worker(
    "POST",
    "/internal/v1/jobs/" + secondClaim.data.id + "/complete",
    {
      leaseToken: secondClaim.data.leaseToken,
      pdfBase64: Buffer.from(
        "%PDF-1.7\\nPDF_AFTER_RECLAIM\\n%%EOF\\n",
      ).toString("base64"),
    },
  );
  assert.equal(completed.data.state, "completed");
});

test("broker client times out on a stalled HTTPS peer and reports an unavailable broker", async () => {
  const stalled = https.createServer(
    {
      cert: readFileSync(serverCertificate),
      key: readFileSync(serverKey),
    },
    () => {
      // Deliberately never end the response; the actual transport timeout must fire.
    },
  );
  await new Promise((resolve, reject) => {
    stalled.once("error", reject);
    stalled.listen(0, "127.0.0.1", resolve);
  });
  const stalledPort = stalled.address().port;
  const timeoutClient = clientFor(
    stalledPort,
    clsiCertificate,
    clsiKey,
    caOne.cert,
    150,
  );
  await assert.rejects(
    timeoutClient("GET", "/stall"),
    (error) => error.code === "BROKER_REQUEST_TIMEOUT",
  );
  await new Promise((resolve) => stalled.close(resolve));

  const unavailablePort = await reservePort();
  const unavailableClient = clientFor(
    unavailablePort,
    clsiCertificate,
    clsiKey,
    caOne.cert,
    500,
  );
  await assert.rejects(
    unavailableClient("GET", "/v1/jobs/123e4567-e89b-42d3-a456-426614174000"),
    (error) => error.code === "ECONNREFUSED",
  );
});

test("broker restart reloads encrypted queue state and a fresh worker reconnects", async () => {
  const scope = {
    tenantId: "tenant-restart",
    userId: "user-restart",
    projectId: "project-restart",
  };
  const client = scopedClient(clsi, scope);
  const submitted = await client(
    "POST",
    "/v1/jobs",
    basePayload(scope, markerA),
  );
  const firstClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(firstClaim.data.id, submitted.data.id);
  const oldPort = port;
  const oldWorker = worker;
  const oldBrokerExit = brokerExit;
  const encryptedBeforeRestart = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  assert.ok(!encryptedBeforeRestart.includes(markerA));

  broker.kill("SIGTERM");
  await oldBrokerExit;
  await assert.rejects(
    oldWorker(
      "GET",
      "/internal/v1/jobs/" +
        firstClaim.data.id +
        "/control?leaseToken=" +
        encodeURIComponent(firstClaim.data.leaseToken),
    ),
    (error) => error.code === "ECONNREFUSED",
  );

  await startBroker();
  assert.notEqual(port, oldPort);
  const secondClaim = await worker("POST", "/internal/v1/claim", {});
  assert.equal(secondClaim.data.id, submitted.data.id);
  assert.notEqual(secondClaim.data.leaseToken, firstClaim.data.leaseToken);
  const pdf = Buffer.from("%PDF-1.7\\nPDF_AFTER_RESTART\\n%%EOF\\n");
  await worker(
    "POST",
    "/internal/v1/jobs/" + secondClaim.data.id + "/complete",
    {
      leaseToken: secondClaim.data.leaseToken,
      pdfBase64: pdf.toString("base64"),
    },
  );
  const reconnectedClient = scopedClient(clsi, scope);
  const output = await reconnectedClient(
    "GET",
    "/v1/jobs/" + submitted.data.id + "/output.pdf",
  );
  assert.deepEqual(output.bytes, pdf);
  const encryptedAfterRestart = await readFile(
    path.join(dataDir, "state.enc.json"),
    "utf8",
  );
  assert.ok(!encryptedAfterRestart.includes(markerA));
  assert.ok(!encryptedAfterRestart.includes(pdf.toString("base64")));
});
