export const MAX_FILES = 500;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_SOURCE_BYTES = 32 * 1024 * 1024;
export const MAX_PDF_BYTES = 64 * 1024 * 1024;
export const COMPILERS = Object.freeze(["pdflatex", "xelatex", "lualatex"]);

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class ProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
  }
}

function exactKeys(value, expected, label, optional = []) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ProtocolError("INVALID_SCHEMA", label + " must be an object");
  }
  const actual = Object.keys(value).sort();
  const required = [...expected].sort();
  const allowed = new Set([...expected, ...optional]);
  if (
    required.some((key) => !Object.hasOwn(value, key)) ||
    actual.some((key) => !allowed.has(key))
  ) {
    throw new ProtocolError(
      "INVALID_SCHEMA",
      label + " contains missing or unsupported fields",
    );
  }
}

function identifier(value, label) {
  if (typeof value !== "string" || !ID_RE.test(value)) {
    throw new ProtocolError("INVALID_ID", label + " is invalid");
  }
  return value;
}

export function validateRelativePath(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 1024) {
    throw new ProtocolError("INVALID_PATH", "Resource path is invalid");
  }
  if (
    value.includes("\\") ||
    value.includes("\0") ||
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value)
  ) {
    throw new ProtocolError(
      "INVALID_PATH",
      "Absolute or platform-specific paths are forbidden",
    );
  }
  const parts = value.split("/");
  if (
    parts.some(
      (part) =>
        part === "" || part === "." || part === ".." || part.length > 255,
    )
  ) {
    throw new ProtocolError(
      "INVALID_PATH",
      "Path traversal or empty path segments are forbidden",
    );
  }
  if (parts.some((part) => part.startsWith("."))) {
    throw new ProtocolError(
      "INVALID_PATH",
      "Hidden resource paths are not accepted",
    );
  }
  return parts.join("/");
}

function decodeBase64(value) {
  if (typeof value !== "string") {
    throw new ProtocolError(
      "INVALID_BASE64",
      "Resource content must be canonical base64",
    );
  }
  const maxEncodedBytes = Math.ceil(MAX_FILE_BYTES / 3) * 4;
  if (value.length > maxEncodedBytes) {
    throw new ProtocolError(
      "RESOURCE_TOO_LARGE",
      "Resource exceeds the per-file limit",
    );
  }
  if (value.length % 4 !== 0) {
    throw new ProtocolError(
      "INVALID_BASE64",
      "Resource content must be canonical base64",
    );
  }
  const bytes = Buffer.from(value, "base64");
  if (bytes.length > MAX_FILE_BYTES) {
    throw new ProtocolError(
      "RESOURCE_TOO_LARGE",
      "Resource exceeds the per-file limit",
    );
  }
  if (bytes.toString("base64") !== value) {
    throw new ProtocolError(
      "INVALID_BASE64",
      "Resource content must be canonical base64",
    );
  }
  return bytes;
}

export function validateJobPayload(input) {
  exactKeys(
    input,
    [
      "version",
      "tenantId",
      "userId",
      "projectId",
      "buildId",
      "compiler",
      "rootResourcePath",
      "files",
    ],
    "job",
    ["stopOnFirstError"],
  );
  const stopOnFirstError =
    input.stopOnFirstError === undefined ? false : input.stopOnFirstError;
  if (typeof stopOnFirstError !== "boolean") {
    throw new ProtocolError(
      "INVALID_SCHEMA",
      "stopOnFirstError must be a boolean when provided",
    );
  }
  if (input.version !== 1) {
    throw new ProtocolError(
      "UNSUPPORTED_VERSION",
      "Only protocol version 1 is supported",
    );
  }
  const tenantId = identifier(input.tenantId, "tenantId");
  const userId = identifier(input.userId, "userId");
  const projectId = identifier(input.projectId, "projectId");
  if (typeof input.buildId !== "string" || !UUID_RE.test(input.buildId)) {
    throw new ProtocolError("INVALID_BUILD_ID", "buildId must be a UUID");
  }
  if (!COMPILERS.includes(input.compiler)) {
    throw new ProtocolError(
      "UNSUPPORTED_COMPILER",
      "Compiler is not in the server allow-list",
    );
  }
  const rootResourcePath = validateRelativePath(input.rootResourcePath);
  if (!rootResourcePath.toLowerCase().endsWith(".tex")) {
    throw new ProtocolError(
      "INVALID_ROOT_RESOURCE",
      "rootResourcePath must reference a TeX source",
    );
  }
  if (
    !Array.isArray(input.files) ||
    input.files.length < 1 ||
    input.files.length > MAX_FILES
  ) {
    throw new ProtocolError(
      "INVALID_FILES",
      "files must contain between 1 and " + MAX_FILES + " resources",
    );
  }
  const seen = new Set();
  let totalBytes = 0;
  const files = input.files.map((file, index) => {
    exactKeys(file, ["path", "contentBase64"], "files[" + index + "]");
    const path = validateRelativePath(file.path);
    if (seen.has(path))
      throw new ProtocolError("DUPLICATE_PATH", "Duplicate resource path");
    seen.add(path);
    const bytes = decodeBase64(file.contentBase64);
    totalBytes += bytes.length;
    if (totalBytes > MAX_SOURCE_BYTES) {
      throw new ProtocolError(
        "SOURCE_TOO_LARGE",
        "Project source exceeds the total size limit",
      );
    }
    return { path, contentBase64: bytes.toString("base64") };
  });
  if (!seen.has(rootResourcePath)) {
    throw new ProtocolError(
      "ROOT_RESOURCE_MISSING",
      "rootResourcePath is not included in files",
    );
  }
  return {
    version: 1,
    tenantId,
    userId,
    projectId,
    buildId: input.buildId,
    compiler: input.compiler,
    rootResourcePath,
    stopOnFirstError,
    files,
    sourceBytes: totalBytes,
  };
}

export function decodePdf(value) {
  if (
    typeof value !== "string" ||
    value.length % 4 !== 0 ||
    value.length > Math.ceil(MAX_PDF_BYTES / 3) * 4
  ) {
    throw new ProtocolError("INVALID_PDF", "PDF payload is invalid");
  }
  const bytes = Buffer.from(value, "base64");
  if (
    bytes.length < 5 ||
    bytes.length > MAX_PDF_BYTES ||
    bytes.toString("base64") !== value ||
    bytes.subarray(0, 5).toString("ascii") !== "%PDF-"
  ) {
    throw new ProtocolError("INVALID_PDF", "PDF signature or size is invalid");
  }
  return bytes;
}

export function publicJobView(job) {
  return {
    id: job.id,
    state: job.state,
    tenantId: job.request.tenantId,
    userId: job.request.userId,
    projectId: job.request.projectId,
    buildId: job.request.buildId,
    compiler: job.request.compiler,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt || null,
    failureCode: job.failureCode || null,
    pdfBytes: job.pdfBase64 ? Buffer.byteLength(job.pdfBase64, "base64") : 0,
  };
}
