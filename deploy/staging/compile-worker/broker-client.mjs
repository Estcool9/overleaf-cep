import https from "node:https";
import { readFile } from "node:fs/promises";

export function createBrokerClient({
  brokerUrl,
  caFile,
  certFile,
  keyFile,
  timeoutMs = 20_000,
  maxResponseBytes = 90 * 1024 * 1024,
  readFileFn = readFile,
  requestFn = https.request,
} = {}) {
  return async function brokerRequest(
    method,
    route,
    payload = undefined,
    extraHeaders = {},
  ) {
    if (!brokerUrl || !caFile || !certFile || !keyFile) {
      throw new Error("Worker mTLS configuration is incomplete");
    }
    const base = new URL(brokerUrl);
    if (base.protocol !== "https:")
      throw new Error("BROKER_URL must use HTTPS");
    const url = new URL(route, base);
    if (url.origin !== base.origin)
      throw new Error("Broker route cannot change origin");

    const [ca, cert, key] = await Promise.all([
      readFileFn(caFile),
      readFileFn(certFile),
      readFileFn(keyFile),
    ]);
    const body =
      payload === undefined ? null : Buffer.from(JSON.stringify(payload));

    return await new Promise((resolve, reject) => {
      const request = requestFn(
        url,
        {
          method,
          ca,
          cert,
          key,
          minVersion: "TLSv1.2",
          rejectUnauthorized: true,
          headers: {
            ...extraHeaders,
            ...(body
              ? {
                  "content-type": "application/json",
                  "content-length": body.length,
                }
              : {}),
          },
        },
        (response) => {
          const chunks = [];
          let size = 0;
          response.on("data", (chunk) => {
            size += chunk.length;
            if (size > maxResponseBytes) {
              const error = new Error("Broker response exceeds limit");
              error.code = "BROKER_RESPONSE_TOO_LARGE";
              response.destroy(error);
              return;
            }
            chunks.push(chunk);
          });
          response.on("end", () => {
            const bytes = Buffer.concat(chunks);
            let data = null;
            if (bytes.length) {
              try {
                data = JSON.parse(bytes.toString("utf8"));
              } catch {
                data = { raw: bytes.toString("utf8") };
              }
            }
            if (response.statusCode < 200 || response.statusCode >= 300) {
              const error = new Error(
                data?.error?.code || "BROKER_REQUEST_FAILED",
              );
              error.statusCode = response.statusCode;
              error.code = data?.error?.code || "BROKER_REQUEST_FAILED";
              reject(error);
            } else {
              resolve({ statusCode: response.statusCode, data, bytes });
            }
          });
        },
      );

      request.setTimeout(timeoutMs, () => {
        const error = new Error("Broker request timed out");
        error.code = "BROKER_REQUEST_TIMEOUT";
        request.destroy(error);
      });
      request.on("error", reject);
      if (body) request.write(body);
      request.end();
    });
  };
}
