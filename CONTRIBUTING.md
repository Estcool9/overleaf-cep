# Contribuer

Merci de contribuer à cette distribution communautaire indépendante d’Overleaf CE+.

## Coordination et périmètre

- Utilisez l’issue et la PR comme source de vérité ; revendiquez les chemins exacts dans l’issue avant de travailler en parallèle.
- Base de contribution : `ext-ce`. Gardez une PR ciblée, avec un sujet et un périmètre explicites.
- Toute modification de l’authentification, des migrations, de Docker/Compose, du déploiement, de MCP, de la CI ou des releases exige une revue humaine.

## Validation

- Exécutez `bash tools/check-local.sh`, puis les suites concernées via `WORKSPACE_CI_ONLY` (`tools/workspace-ci.json`).
- Indiquez les commandes réellement exécutées, leurs résultats et les contrôles omis. Ne présentez jamais un test non exécuté comme réussi.
- Utilisez un environnement isolé et des données synthétiques pour les tests d’intégration et migrations.

## Sécurité et licence

- Ne commitez aucun secret, token, `.env`, cookie, dump, donnée utilisateur ou configuration privée. N’accédez pas à la production.
- Préservez AGPL-3.0, les mentions amont et les licences tierces.
- Signalez les vulnérabilités selon `SECURITY.md`, jamais dans une issue publique.

## MCP

Les intégrations MCP restent hors du cœur. Voir [docs/INTEGRATIONS-MCP.md](docs/INTEGRATIONS-MCP.md) et le dépôt [overleaf-mcp-quickstart](https://github.com/Estcool9/overleaf-mcp-quickstart).
