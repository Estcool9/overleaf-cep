# Release process

`.github/workflows/release-images.yml` is the executable source of truth for permitted refs, inputs, exact-source validation, supported platforms, vulnerability scans, SBOMs, provenance attestations and tag promotion. Do not duplicate branch names, image pins or workflow steps here.

A successful image release is not a production deployment. Production changes require separate human authorization, isolated staging validation with synthetic data, verified backup/restore evidence and an explicit rollback decision. Never include secrets, user content or production configuration in release artifacts. Preserve AGPL-3.0 and third-party notices.
