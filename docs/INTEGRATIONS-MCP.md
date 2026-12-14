À lire quand : vous concevez ou maintenez un client/serveur MCP pour Overleaf.
Résumé : MCP est une intégration optionnelle externe ; le cœur Overleaf doit rester autonome.

# Intégrations MCP — frontière du projet

## Décision d’architecture

- Les intégrations MCP vivent hors du cœur Overleaf.
- Le dépôt d’intégration de référence est [overleaf-mcp-quickstart](https://github.com/Estcool9/overleaf-mcp-quickstart).
- Le serveur web Overleaf ne devient pas un serveur MCP et ne dépend pas d’un MCP pour démarrer.
- Un déploiement peut ajouter une intégration avec le profil Compose optionnel `mcp` lorsqu’un compose compatible est publié.
- L’intégration ne doit pas introduire de secret, cookie ou identité partagée dans le cœur.

## Contrat de compatibilité

1. API Overleaf standard disponible sans MCP.
2. MCP désactivé par défaut et optionnel au déploiement.
3. Authentification et autorisation restent liées à l’identité de chaque utilisateur.
4. Aucun partage de cookie jar entre utilisateurs.
5. Les erreurs MCP ne doivent pas empêcher l’éditeur de fonctionner.
6. Versions d’API, outils et schémas documentés côté dépôt MCP.
7. Tests automatisés de compatibilité à chaque changement du contrat.
8. Tests avec au moins deux identités synthétiques isolées.

## Vérification

- Le dépôt Overleaf ne doit pas importer le runtime MCP dans le chemin de démarrage.
- Le profil optionnel doit être vérifié par CI dans un job dédié.
- Le profil par défaut doit fonctionner sans service MCP.
- Les tests ne doivent utiliser que des comptes et projets synthétiques.
- Les résultats et versions sont consignés dans `docs/MCP-COMPATIBILITY.md`.

## Limites

Ce document décrit une frontière souhaitée, pas une preuve de compatibilité validée. Ne pas ajouter de configuration de production, URL privée, identifiant d’hôte, jeton ou cookie. Les changements dans `mcp/**`, Docker ou Compose sont hors périmètre `docs/` et exigent une PR séparée avec approbation humaine.
