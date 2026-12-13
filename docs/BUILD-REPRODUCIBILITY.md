# Build reproducibility and image supply chain

## Fixed inputs

The Estcool9 image release workflow builds `linux/amd64` only. Inputs pinned in source are:

- Phusion Baseimage `noble-1.0.3` by manifest digest `sha256:1aa29014933e387924ffab17954ce4acb7f3ffce7625e6927b8d970c8726bf12`.
- Ubuntu 24.04 archive at snapshot `20261213T000000Z`; `APT::Snapshot` is configured before the package index update, including the security pocket.
- Node.js `24.18.1` from the official Linux x64 tarball, checked against the SHA-256 published alongside that exact release:
  `d6c664df3f3f61458e8c277585571328522d705166723a7c7823a9253a4d15a0`.
- Yarn `4.18.0` and the workspace dependency graph in `yarn.lock`; CI enforces `yarn install --immutable`.

Node.js release checksum source: https://nodejs.org/download/release/v24.18.1/SHASUMS256.txt

Ubuntu 24.04 supports the official snapshot service and the global `APT::Snapshot` configuration. The chosen timestamp is recorded in `server-ce/Dockerfile-base`; changing it is a reviewed dependency update, not an implicit rebuild change.

## Release pipeline

`.github/workflows/release-images.yml` is manual-only and accepts a version label. It refuses to run from any ref other than `ext-ce` and requires a successful Application validation run for the exact source SHA.

The TeX Live base is first built and pushed under a unique run/attempt preflight tag. That exact remote artifact is pulled back and scanned. The application image is then built and pushed from the exact base-image digest, also under the unique preflight tag. Both images are scanned for HIGH/CRITICAL vulnerabilities and receive SPDX SBOMs.

Only after both scans succeed are provenance and SBOM attestations published for the preflight image digests. The release and source-SHA tags are then created from those same registry digests with Buildx imagetools. The workflow verifies that every promoted tag still resolves to the attested digest, then verifies provenance and SPDX attestations against the promoted images. A failed scan or attestation therefore prevents release tags from being published.

Existing version, source-SHA and preflight tags are checked before the build. A single concurrency group serializes image releases to prevent competing pushes to the same SHA tag. The scan reports and SPDX SBOMs are uploaded as artifacts. No `latest` reference is created.

GHCR preflight tags remain run-scoped references used for scanning and attestation; they are not candidate release tags. The workflow never deploys the images. It does not publish a compile-worker image because the isolated worker is not implemented or accepted.

## Reproducibility boundary

The pinned OS package snapshot, base image digest and Node.js tarball digest make those inputs stable. This is not yet a claim of byte-for-byte reproducible images.

The TeX Live installer currently uses a mirror's live `tlnet` repository and resolves `tlmgr` packages at build time. The installer archive signature and SHA-512 are verified, but the package repository itself is not a frozen, digest-pinned snapshot. Consequently, a future build from the same commit can contain newer TeX Live package revisions. The exact TeX Live repository snapshot must be archived, independently checksummed and referenced by an immutable URL before the build can be called fully reproducible.

The release workflow currently targets amd64. Multi-architecture output, compiler worker images and fully pinned external conversion images are not part of this candidate.

## Status

No image has been built or published by this workflow yet. A release exists only after a successful manual run records both GHCR references, both SHA-256 digests, SBOM artifacts, vulnerability scan reports, provenance attestations and SPDX attestations. No claim is made about image runtime compatibility until the staging smoke and LaTeX matrix tests pass.
