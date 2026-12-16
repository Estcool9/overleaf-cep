import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { decryptStateSnapshot, encryptStateSnapshot } from "./state-crypto.mjs"

test("broker state is encrypted at rest and decrypts with a dedicated 32-byte key", () => {
  const key = randomBytes(32)
  const plainText = JSON.stringify({ jobs: { user: "synthetic-user", source: "latex-source-private" } })
  const encrypted = encryptStateSnapshot(plainText, key)
  assert.ok(!encrypted.includes("latex-source-private"))
  assert.equal(decryptStateSnapshot(encrypted, key), plainText)
})

test("broker state tampering and wrong keys fail authenticated decryption", () => {
  const key = randomBytes(32)
  const encrypted = encryptStateSnapshot(JSON.stringify({ jobs: {} }), key)
  assert.throws(() => decryptStateSnapshot(encrypted, randomBytes(32)))
  const envelope = JSON.parse(encrypted)
  const tag = Buffer.from(envelope.tag, "base64")
  tag[0] ^= 0xff
  envelope.tag = tag.toString("base64")
  assert.throws(() => decryptStateSnapshot(JSON.stringify(envelope), key))
})

test("broker state rejects keys other than exactly 32 bytes", () => {
  assert.throws(() => encryptStateSnapshot("{}", randomBytes(16)), /32 bytes/)
})
