# Staging CT116 — Overleaf CE+

Ce profil est exclusivement destiné à CT116 et à des données synthétiques. Il ne modifie pas CT106, ne lit pas les données de production et n'autorise aucun cutover. Le profil candidat historique `deploy/production` n'est pas utilisé par ce runbook.

## Garde-fous et architecture

- Projet Compose fixe : `estcool9-overleaf-staging-ct116`.
- Réseau backend isolé et dédié; réseau egress distinct. MongoDB et Redis n'ont aucun port hôte publié.
- Volumes nommés exclusivement `estcool9-overleaf-staging-ct116-*`; ne jamais les partager avec une autre installation.
- Images Overleaf, MongoDB, Redis et Mailpit obligatoirement référencées par digest SHA-256. Les placeholders de `.env.example` ne sont pas des images utilisables.
- Mailpit SMTP (1025) et UI (8025) publiés sur loopback uniquement; le web envoie uniquement vers Mailpit.
- Aucun `docker.sock`, token Docker ou socket runtime n'est monté dans le conteneur web.
- Inscriptions, accès public, partages anonymes et galerie de templates désactivés.
- `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` et conversions désactivées. Le smoke vérifie le refus CLSI `503 UNTRUSTED_EXECUTION_DISABLED` tant que le worker isolé n'a pas passé les tests adversariaux.
- Le test `latexmk` compile uniquement une fixture versionnée et synthétique dans le conteneur web. Cela ne teste ni ne contourne le chemin de compilation CLSI.

## De zéro à « staging up »

Exécuter ces commandes manuellement sur CT116 dans une copie propre du dépôt. Ne jamais les exécuter sur CT106.

1. Vérifier l'hôte et le dépôt, puis copier la configuration :
   ```bash
   cd /opt/overleaf-cep
   cd deploy/staging
   cp .env.example .env
   chmod 0600 .env
   ```
2. Remplacer les quatre images placeholder par des références digest réelles vérifiées. L'image Overleaf vient du GHCR privé après une release réussie; les images MongoDB, Redis et Mailpit doivent aussi être épinglées par digest. Tant que les digests ne sont pas publiés et vérifiés, ne pas démarrer.
3. Configurer `OVERLEAF_SITE_URL` vers un nom DNS staging dédié. Au début, garder `OVERLEAF_BIND_ADDRESS=127.0.0.1` et `OVERLEAF_HTTP_PORT=8080`.
4. Générer les secrets locaux idempotents :
   ```bash
   ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/init-secrets.sh
   ```
   Les valeurs ne sont jamais affichées. Les fichiers sont en mode 0600 sous `deploy/staging/secrets/`; ce dossier et `.env` sont ignorés par Git. Ne pas régénérer les secrets d'une base existante ou restaurée.
5. Authentifier Docker à GHCR interactivement avec un jeton limité à `read:packages` (ne jamais le mettre dans `.env`, un script versionné ou un log). Exemple avec un shell sans traçage :
   ```bash
   read -rp "GHCR username: " GHCR_USER
   read -rsp "GHCR read:packages token: " GHCR_TOKEN; echo
   printf '%s' "$GHCR_TOKEN" | docker login ghcr.io --username "$GHCR_USER" --password-stdin
   unset GHCR_TOKEN
   ```
6. Valider le rendu Compose sans démarrer de service :
   ```bash
   ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh config
   ```
7. Préparer l'accès NPM avant tout changement de bind address. Demande à l'opérateur réseau : autoriser uniquement `<NPM_LAN_IP>/32` en source vers `<CT116_LAN_IP>:80/tcp`; refuser les autres sources. Sur NPM, l'upstream sera `http://<CT116_LAN_IP>:80`, avec les en-têtes proxy standards. Remplacer les placeholders par les IP réellement relevées. **Ce dépôt n'applique aucune règle pare-feu.**
8. Après approbation explicite du pare-feu, régler `OVERLEAF_BIND_ADDRESS=<CT116_LAN_IP>`, `OVERLEAF_HTTP_PORT=80` et `OVERLEAF_TRUSTED_PROXY_IPS=<NPM_LAN_IP>/32`, puis revalider `config`.
9. Démarrer uniquement avec une confirmation explicite, sur CT116 :
   ```bash
   ESTCOOL9_DEPLOYMENT_ENV=staging ESTCOOL9_CONFIRM_STAGING_UP=yes ./bin/deploy-staging.sh up
   ```
10. Provisionner un compte propriétaire synthétique et, plus tard, un collaborateur synthétique via le processus d'administration approuvé. Ne pas activer les inscriptions publiques. Lancer les smoke tests depuis une copie du dépôt avec Node/Corepack/Yarn et Cypress installés :
   ```bash
   ESTCOOL9_DEPLOYMENT_ENV=staging \
   CYPRESS_BASE_URL="https://<STAGING_HOST>" \
   CYPRESS_E2E_USER_EMAIL="<SYNTHETIC_EMAIL>" \
   CYPRESS_E2E_USER_PASSWORD="<SYNTHETIC_PASSWORD>" \
   ./bin/smoke-tests.sh
   ```
   Les mots de passe Cypress ne sont pas écrits dans le dépôt. Ne pas lancer le shell avec `set -x`.

## Ce que les smoke tests prouvent — et ne prouvent pas

- Connexion navigateur avec compte synthétique, création d'un projet vierge, édition, sauvegarde/rechargement et suppression du projet de test.
- Le bouton compile est appelé, et le refus attendu `503 UNTRUSTED_EXECUTION_DISABLED` est vérifié.
- Une fixture LaTeX synthétique est compilée par `latexmk` natif dans l'image web, en dehors de CLSI.
- Un message synthétique `.invalid` est soumis au SMTP local Mailpit; l'API Mailpit doit le retrouver.
- Ces contrôles ne prouvent pas la compilation Overleaf, le worker isolé, l'isolation multi-tenant, l'acceptation OAuth/MCP, la sauvegarde/restauration ou la continuité avec les identités de production.

## Arrêt et rollback staging

```bash
ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh ps
ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh stop
ESTCOOL9_DEPLOYMENT_ENV=staging ./bin/deploy-staging.sh down
```

`down` préserve les volumes. Ne pas utiliser `docker compose down -v`. La suppression/recréation des volumes n'est pas une procédure de rollback.

## Sauvegarde, clés et décisions en attente

Les scripts de sauvegarde existants n'ont pas encore passé une répétition complète sur données synthétiques; l'archive actuelle exclut `.env` et les fichiers secrets qui doivent être conservés séparément. Aucune destination hors-site n'est configurée. Choisir d'abord le stockage distant et le mode de récupération de clé; rien n'est uploadé par ce profil.

## État de validation

La CI valide uniquement la structure avec `docker compose config --quiet`, des fichiers secrets temporaires et des digests factices. Elle ne fait aucun `up`. Le staging n'a pas été démarré sur CT116; aucune preuve runtime n'est revendiquée.
