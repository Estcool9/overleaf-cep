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

The TeX Live base is first built and pushed under a unique run/attempt preflight tag. That exact remote artifact is pulled back and scanned. The application image is then built FROM that preflight base, loaded locally, scanned, and only after both scans pass are version and source-SHA tags pushed. Existing version, SHA and preflight tags are checked before the build. A single concurrency group serializes image releases to prevent competing pushes to the same SHA tag.

Trivy generates SPDX JSON SBOMs and fails on HIGH/CRITICAL vulnerabilities. Scan outputs and SBOM files are uploaded as artifacts. The final image digests are recorded in the run summary and both image provenance and SBOM attestations are published with GitHub artifact attestations.

GHCR preflight tags are temporary build references, not candidate release tags. No `latest` reference is created. The workflow never deploys the images.

## Reproducibility boundary

The pinned OS package snapshot, base image digest and Node.js tarball digest make those inputs stable. This is not yet a claim of byte-for-byte reproducible images.

The TeX Live installer currently uses a mirror's live `tlnet` repository and resolves `tlmgr` packages at build time. The installer archive signature and SHA-512 are verified, but the package repository itself is not a frozen, digest-pinned snapshot. Consequently, a future build from the same commit can contain newer TeX Live package revisions. The exact TeX Live repository snapshot must be archived, independently checksummed and referenced by an immutable URL before the build can be called fully reproducible.

The release workflow currently targets amd64. Multi-architecture output, compiler worker images and fully pinned external conversion images are not part of this candidate.

## Status

No image has been built or published by this workflow yet. A release exists only after a successful manual run records both GHCR references, both SHA-256 digests, SBOM artifacts, vulnerability scan reports and attestations. No claim is made about image runtime compatibility until the staging smoke and LaTeX matrix tests pass.
