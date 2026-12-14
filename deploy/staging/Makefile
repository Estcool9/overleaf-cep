.PHONY: config up ps logs stop down smoke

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
	ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/smoke-tests.sh
