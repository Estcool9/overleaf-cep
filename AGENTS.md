# Garde-fous agent

- N’accédez jamais à la production, aux données utilisateur, aux secrets ou à la configuration privée. Utilisez uniquement des comptes et projets synthétiques pour les validations.
- Arrêtez-vous et demandez une revue humaine avant toute modification touchant l’authentification/session, les migrations, Docker/Compose, le déploiement, MCP, la CI ou les releases. Ne contournez aucun contrôle et ne réécrivez pas un historique partagé.
- Vérifiez le code et les tests avant d’affirmer qu’un comportement existe. Distinguez explicitement ce qui est implémenté, validé ou seulement prévu ; ne rapportez que les contrôles réellement exécutés.
