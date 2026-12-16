.PHONY: config up ps logs stop down smoke worker-test worker-check worker-shellcheck

config:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh config

up:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh up

ps:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh ps

logs:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh logs

stop:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh stop

down:
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh down

smoke:
	ESTCOOL9_DEPLOYMENT_ENV=staging ESTCOOL9_CONFIRM_STAGING_SMOKE=yes ./bin/smoke-tests.sh

worker-check:
	node --check compile-worker/protocol.mjs
	node --check compile-worker/broker.mjs
	node --check compile-worker/worker-agent.mjs

worker-test: worker-check
	node --test compile-worker/*.test.mjs

worker-shellcheck:
	shellcheck bin/*.sh
