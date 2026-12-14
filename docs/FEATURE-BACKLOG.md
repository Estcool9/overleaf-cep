# Backlog de fonctionnalités

Ce document liste des idées d'évolution de la distribution. Il ne constitue pas un engagement de livraison, et rien ici n'est implémenté sauf mention contraire. Voir aussi la [feuille de route](ROADMAP.md), qui décrit les travaux de validation et de mise en production.

## Objectif

Offrir une instance Overleaf plus complète, plus rapide et mieux gérée pour un petit groupe d'utilisateurs, en conservant la base d'utilisateurs existante, une intégration MCP par utilisateur et la possibilité d'exécuter du Python.

## Principes

1. Préserver utilisateurs, mots de passe, projets, historique et permissions.
2. Garder l'interface et le flux de travail natifs d'Overleaf.
3. Les intégrations optionnelles restent optionnelles.
4. Mesurer avant d'optimiser. Ne pas affaiblir `latexmk`, `shell-escape` ou l'isolation de façon globale.
5. Vérifier si CE+ amont fournit déjà une fonction avant de la développer.

Priorité : P0 indispensable avant production, P1 fort impact, P2 utile, P3 plus tard. Effort : S, M ou L.

## A. Compilation et vitesse

Une compilation LaTeX utilise un seul cœur : plus de processeurs aide plusieurs projets en parallèle, pas un seul projet. Les gains viennent surtout du bac à sable (qui autorise des optimisations comme TikZ externalisé) et de l'optimisation des projets.

| # | Idée | Priorité | Effort |
|---|---|---|---|
| A1 | Compilation en bac à sable avec accès Docker restreint, ou worker et broker séparés | P1 | M à L |
| A2 | Image TeX Live par projet, liste blanche épinglée par digest | P1 | M |
| A3 | `shell-escape` autorisé uniquement dans le bac à sable (TikZ externalisé) | P1 | S après A1 |
| A4 | File de compilation équitable : limite par utilisateur, timeout par projet | P2 | M |
| A5 | Métriques de compilation : durée par moteur et projet, échecs, file d'attente | P2 | M |
| A6 | Guide pour précalculer les figures (PGFPlots vers tables ou PDF en cache) | P2 | S |
| A7 | Suggestion du mode brouillon pour les projets lourds | P3 | S |
| A8 | Moteur alternatif en opt-in par projet, avec repli sur `latexmk` | P3 | L |

## B. Python et exécution de scripts

| # | Idée | Priorité | Effort |
|---|---|---|---|
| B1 | Valider Pyodide dans le navigateur (présent dans CE+) | P1 | S |
| B2 | Worker Python côté serveur, optionnel : sans réseau, quotas CPU, mémoire, temps et sortie, liste blanche de paquets, non-root | P3 | L |
| B3 | Récupérer les sorties (figures, données) comme fichiers du projet | P3 | M |

## C. MCP et API

| # | Idée | Priorité | Effort |
|---|---|---|---|
| C1 | Continuité des identités MCP par utilisateur après migration, avec tests de bout en bout | P0 | M |
| C2 | Jetons d'API par utilisateur, avec portées et révocation | P2 | M |
| C3 | Journal d'audit et limitation de débit pour MCP et API | P2 | M |
| C4 | Tests de contrat de l'API utilisée par le MCP | P1 | S |

## D. Utilisateurs et administration

| # | Idée | Priorité | Effort |
|---|---|---|---|
| D1 | Migration de la base existante, hashes de mots de passe inclus, testée sur copie restaurée | P0 | M |
| D2 | Quotas de stockage par utilisateur et par projet, limites d'upload | P2 | M |
| D3 | Tableau de bord d'administration : usage, compilations, disque, santé | P2 | M |
| D4 | Flux d'invitation simplifié | P3 | S |
| D5 | SSO, OIDC ou LDAP (fournis par CE+), à activer si utile | P3 | S |
| D6 | 2FA et durcissement des mots de passe, selon ce que CE+ fournit déjà | P2 | à évaluer |

## E. Exploitation et fiabilité

| # | Idée | Priorité | Effort |
|---|---|---|---|
| E1 | Sauvegarde chiffrée hors hôte, clé de récupération documentée, restauration prouvée | P0 | M |
| E2 | Images épinglées par digest, SBOM et scan, sans mise à jour automatique | P1 | M |
| E3 | Procédures de mise à jour et de retour arrière documentées et testées | P1 | M |
| E4 | Santé et alertes : endpoint de santé, métriques simples, disque, base et cache | P2 | M |
| E5 | Synchronisation hebdomadaire avec CE+ et Overleaf officiel, par PR de revue | P2 | S |
| E6 | Rotation et assainissement des journaux | P2 | S |

## F. Intégrations optionnelles

- Nextcloud : import et export, conflits, permissions, à valider.
- Git et GitHub : sauvegarde privée et restauration, à valider.
- SMTP : tester vers un récepteur de test avant tout envoi réel.
- Galerie de modèles : reste désactivée tant que le rapport de sécurité amont n'est pas résolu.

## G. À vérifier avant de développer

Suivi des modifications, commentaires, palette de symboles, historique étendu, authentification externe et intégrations de dépôts peuvent déjà exister dans CE+. Comparer avec la liste des fonctions amont avant d'écrire du code.

## Hors périmètre

- Réécrire Overleaf ou modifier son interface.
- Dépendre d'un service cloud tiers pour le fonctionnement de base.
- Ouvrir la compilation à des utilisateurs non fiables sans isolation prouvée.
- Placer la base de données, le cache ou les données de projet en mémoire volatile.

## Ordre conseillé

1. D1, E1, C1 : données, sauvegarde et MCP. Sans eux, pas de migration.
2. A1 à A3 et B1 : bac à sable, `shell-escape` sûr, Python dans le navigateur.
3. E2, E3, C4 : reproductibilité, retour arrière, tests de contrat.
4. A4, A5, D2, D3, E4 : gestion et supervision.
5. Le reste seulement si un besoin réel apparaît.
