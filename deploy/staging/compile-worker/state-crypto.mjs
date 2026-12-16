import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

function assertKey(key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) {
    throw new TypeError("State encryption key must be exactly 32 bytes")
  }
}

export function encryptStateSnapshot(plainText, key, iv = randomBytes(12)) {
  assertKey(key)
  if (typeof plainText !== "string" || !Buffer.isBuffer(iv) || iv.length !== 12) {
    throw new TypeError("State plaintext and 96-bit IV are required")
  }
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()])
  return JSON.stringify({
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  }) + "\n"
}

export function decryptStateSnapshot(serialized, key) {
  assertKey(key)
  const envelope = JSON.parse(serialized)
  if (envelope.version !== 1 || envelope.algorithm !== "aes-256-gcm") {
    throw new Error("Unsupported broker state envelope")
  }
  const iv = Buffer.from(envelope.iv, "base64")
  const tag = Buffer.from(envelope.tag, "base64")
  const ciphertext = Buffer.from(envelope.ciphertext, "base64")
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length > 256 * 1024 * 1024) {
    throw new Error("Invalid broker state envelope")
  }
  const decipher = createDecipheriv("aes-256-gcm", key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
}
