À lire quand : vous devez effectuer une opération répétable sans relire tout le dépôt.
Résumé : quatre recettes courtes ; adaptez-les à la tâche réservée.

# Playbooks

## Corriger la CI

1. Lire `TASKS.md` et réserver les fichiers CI/code.
2. Vérifier le HEAD et le run qui échoue sur `ext-ce`.
3. Isoler la première étape réellement en échec.
4. Reproduire seulement le test concerné.
5. Modifier le minimum dans une branche `ci/` approuvée.
6. Ne pas masquer un test ni élargir une allow-list sans preuve.
7. Lancer les validations locales pertinentes.
8. Exécuter Prettier avant push.
9. Ouvrir une PR vers `ext-ce` et joindre les preuves.
10. Vérifier les checks et le résultat de fusion automatisée.

## Ajouter une documentation

1. Lire `TASKS.md` et réserver le fichier.
2. Partir du HEAD `ext-ce`.
3. Ajouter « À lire quand » et « Résumé » en tête.
4. Écrire des phrases courtes et des commandes copiables.
5. Garder le fichier sous 150 lignes.
6. Vérifier les liens relatifs et les chemins.
7. Ne jamais copier d’information privée ou de production.
8. Lancer Prettier sur les fichiers modifiés.
9. Relire le diff et vérifier le périmètre docs/.
10. Ouvrir une PR petite vers `ext-ce`.

## Préparer une PR

1. Vérifier propriétaire et branche dans `TASKS.md`.
2. Confirmer que la base est `ext-ce`.
3. Garder un seul thème et aucun chemin interdit.
4. Décrire le problème et le changement.
5. Lister les fichiers modifiés.
6. Donner les commandes de test réellement exécutées.
7. Mentionner les tests non exécutés et les risques.
8. Lancer Prettier avant chaque push.
9. Ne pas forcer ni squash localement.
10. Ajouter `needs-human` si une décision protégée est requise.

## Reprendre après plantage

1. Lire le journal de continuité indiqué par le propriétaire.
2. Rechercher la dernière section « PROCHAINE ACTION ».
3. Vérifier GitHub : branche, HEAD, PR et CI.
4. Vérifier `git status` avant toute reprise locale.
5. Si un AVANT existe sans APRÈS, inspecter l’état réel.
6. Ne pas rejouer aveuglément une commande.
7. Reprendre uniquement la prochaine action confirmée.
8. Écrire « AVANT » avant tout changement.
9. Après, noter résultat et preuve non sensible.
10. Ne jamais journaliser secrets, tokens, .env ou empreintes.
