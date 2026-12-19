# Contrat agent

Fork CE+ maintenu indépendamment ; non officiel et non affilié à Overleaf. Base de contribution : `ext-ce`.

## Garde-fous

- Utiliser uniquement des comptes et projets synthétiques, sans secrets réels.
- Ne pas accéder ni modifier la production, les données utilisateurs, les secrets ou la configuration privée. Ne jamais forcer un push ni réécrire un historique partagé.
- Toute modification de l’authentification/session, des migrations, de Docker/Compose, du déploiement, de MCP, de la CI ou des releases exige une revue humaine avant fusion. Ne pas contourner ni désactiver les contrôles.
- Vérifier le code, la configuration et les tests avant de présenter un comportement comme existant ; distinguer ce qui est implémenté, testé ou seulement projeté.

## Validation

- Exécuter `bash tools/check-local.sh`, puis les tests du workspace modifié avec `WORKSPACE_CI_ONLY` (voir `tools/workspace-ci.json`).
- Suivre `.github/workflows/application-validation.yml` et signaler explicitement chaque contrôle non exécuté.
- Pour les travaux lourds, utiliser un environnement jetable (voir `docs/agents/DEVBOX.md`).
