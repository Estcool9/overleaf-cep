import test from "node:test";
import assert from "node:assert/strict";
import {
  validateJobPayload,
  validateRelativePath,
  decodePdf,
  ProtocolError,
  MAX_FILE_BYTES,
} from "./protocol.mjs";

const valid = () => ({
  version: 1,
  tenantId: "staging",
  userId: "synthetic-user-01",
  projectId: "0123456789abcdef01234567",
  buildId: "123e4567-e89b-42d3-a456-426614174000",
  compiler: "pdflatex",
  rootResourcePath: "main.tex",
  files: [
    {
      path: "main.tex",
      contentBase64: Buffer.from(
        "\\documentclass{article}\\begin{document}Hello\\end{document}",
      ).toString("base64"),
    },
  ],
});

test("accepts a bounded source payload", () => {
  const request = validateJobPayload(valid());
  assert.equal(request.compiler, "pdflatex");
  assert.equal(request.files.length, 1);
  assert.equal(request.stopOnFirstError, false);
  assert.ok(request.sourceBytes > 0);
});

test("preserves explicit stopOnFirstError booleans in protocol v1", () => {
  for (const value of [false, true]) {
    const request = validateJobPayload({
      ...valid(),
      stopOnFirstError: value,
    });
    assert.equal(request.stopOnFirstError, value);
  }
});

test("rejects non-boolean stopOnFirstError values", () => {
  for (const value of ["false", "true", 0, 1, null, [], {}]) {
    assert.throws(
      () =>
        validateJobPayload({
          ...valid(),
          stopOnFirstError: value,
        }),
      (error) =>
        error instanceof ProtocolError && error.code === "INVALID_SCHEMA",
      "accepted stopOnFirstError=" + JSON.stringify(value),
    );
  }
});

test("rejects unknown fields such as arbitrary command and image", () => {
  const request = valid();
  request.command = ["sh", "-c", "id"];
  assert.throws(
    () => validateJobPayload(request),
    (error) =>
      error instanceof ProtocolError && error.code === "INVALID_SCHEMA",
  );
});

test("rejects path traversal, absolute paths and backslashes", () => {
  for (const candidate of [
    "../secret",
    "/etc/passwd",
    "a/../../b",
    "C:\\\\temp\\\\x",
    "a//b",
  ]) {
    assert.throws(() => validateRelativePath(candidate), ProtocolError);
  }
});

test("rejects duplicate paths and missing root resource", () => {
  const duplicate = valid();
  duplicate.files.push({ ...duplicate.files[0] });
  assert.throws(
    () => validateJobPayload(duplicate),
    (error) => error.code === "DUPLICATE_PATH",
  );
  const missing = valid();
  missing.files[0].path = "other.tex";
  assert.throws(
    () => validateJobPayload(missing),
    (error) => error.code === "ROOT_RESOURCE_MISSING",
  );
});

test("rejects unsupported compilers and noncanonical base64", () => {
  const unsupported = valid();
  unsupported.compiler = "shell";
  assert.throws(
    () => validateJobPayload(unsupported),
    (error) => error.code === "UNSUPPORTED_COMPILER",
  );
  const malformed = valid();
  malformed.files[0].contentBase64 = "%%%not-base64%%%";
  assert.throws(
    () => validateJobPayload(malformed),
    (error) => error.code === "INVALID_BASE64",
  );
});

test("rejects oversized source data before an unbounded base64 pattern match", () => {
  const oversized = valid();
  oversized.files[0].contentBase64 = Buffer.alloc(
    MAX_FILE_BYTES + 1,
    0x41,
  ).toString("base64");
  assert.throws(
    () => validateJobPayload(oversized),
    (error) =>
      error instanceof ProtocolError && error.code === "RESOURCE_TOO_LARGE",
  );
});

test("validates output signature and refuses non-PDF bytes", () => {
  const pdf = Buffer.from("%PDF-1.7\\n%%EOF\\n");
  assert.equal(
    decodePdf(pdf.toString("base64")).subarray(0, 5).toString(),
    "%PDF-",
  );
  assert.throws(
    () => decodePdf(Buffer.from("not pdf").toString("base64")),
    (error) => error.code === "INVALID_PDF",
  );
});
