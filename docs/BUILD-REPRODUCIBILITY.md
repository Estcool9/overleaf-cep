# Build reproducibility and image supply chain

The executable source of truth for pinned inputs, supported platforms, release refs, validation gates, scans, attestations and tag promotion is:

- `.github/workflows/release-images.yml`
- `server-ce/Dockerfile-base`
- `.nvmrc`, `package.json` and `yarn.lock`

Do not duplicate their current values in agent instructions. Update this document only when a constraint cannot be expressed or verified in those files.

## Reproducibility boundary

The pinned OS snapshot, base-image digest and Node.js archive do not make the complete image byte-for-byte reproducible. The TeX Live installer currently resolves packages from a live `tlnet` repository at build time. An immutable, independently checksummed TeX Live repository snapshot is required before claiming fully reproducible images.

Check the latest release workflow run and the registry for publication state. A date-stamped statement in this document is not evidence that an image was built, scanned, attested or released.
