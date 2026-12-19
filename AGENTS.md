# Agent guardrails

- Never access production, user data, secrets, or private configuration. Use synthetic accounts and projects for validation.
- Stop and request human review before changing authentication or sessions, migrations, Docker/Compose, deployment, MCP, CI, or releases. Do not bypass controls or rewrite shared history.
- Verify code and tests before claiming behavior exists. Clearly distinguish what is implemented, validated, or only planned; report only checks that were actually run.
