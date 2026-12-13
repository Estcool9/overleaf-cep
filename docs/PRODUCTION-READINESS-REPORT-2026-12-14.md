---
title: Overleaf CE+ production readiness — NO-GO
type: operations-readiness-report
date: 2026-12-14
status: NO-GO
candidate_branch: ext-ce
candidate_sha: f04adc2002817578c51b75eee668beccfbeedb9a
---

# Overleaf CE+ — rapport de readiness pré-production

**Décision au 14 décembre 2026 : NO-GO.**  
Ce rapport distingue les preuves observées des exigences non démontrées. Il ne valide aucun cutover.

## 1. Résumé exécutif

Le dépôt CE+ contient un profil Compose isolé, des scripts de sauvegarde/restauration staging, des garde-fous de compilation fermés par défaut et une chaîne CI/GHCR déclarée. Cependant, aucun cycle complet de build, déploiement staging, backup hors-site, restauration de données de production, test MCP multi-identité et répétition rollback n'a été démontré.

Aucune modification de CT106 ni de la route NPM de production n'a été faite pendant cette phase.

## 2. E1 — CI et image GHCR

**État : BLOQUÉ.**

Candidat observé lors de la dernière vérification :
- Branche : ext-ce
- HEAD : f04adc2002817578c51b75eee668beccfbeedb9a
- Run Application validation #211 : [49166971966](https://github.com/Estcool9/overleaf-cep/actions/runs/49166971966), en cours au dernier relevé ; installation Yarn en cours. Ce run n'est pas une preuve de succès.
- Run #206 sur le SHA précédent : [49166622591](https://github.com/Estcool9/overleaf-cep/actions/runs/49166622591), échec de yarn install --immutable (TypeScript 6.0.3 dans le manifeste, verrou Yarn toujours sur 7.0.2).
- Le run #200 sur un SHA plus ancien a passé installation, YAML, formatage, actionlint, validation Compose, puis échoué ShellCheck. Les contrôles de ce run ne valident pas le HEAD actuel.
- Le run #194 sur un SHA plus ancien a échoué pendant le packaging d'une dépendance Git faute de cm-buildhelper.

Le workflow [release-images.yml](https://github.com/Estcool9/overleaf-cep/blob/ext-ce/.github/workflows/release-images.yml) existe, mais aucun run de publication GHCR n'a été observé. Aucun digest d'application ou de base, SBOM, scan Trivy, attestation ou pull par digest n'est donc disponible.

**Critère de sortie E1 non satisfait :** exiger une CI verte sur le SHA exact du candidat, puis seulement lancer la release GHCR et vérifier les artefacts et digests.

## 3. E2 — Staging CT116

**État : BLOQUÉ / configuration partiellement vérifiée.**

Preuves statiques du profil Compose :
- MongoDB et Redis ne publient aucun port hôte et sont sur un réseau backend interne.
- Mailpit est configuré comme SMTP sink ; son UI est liée au loopback hôte.
- Le web écoute en loopback par défaut.
- Inscription publique et partage anonyme read/write sont désactivés.
- CLSI_UNTRUSTED_EXECUTION_ENABLED=false et les conversions sont désactivées.
- Aucun socket Docker ou API Docker n'est monté dans le service web.
- Le service web est également attaché à un réseau bridge egress sans politique d'allowlist définie dans Compose : un contrôle d'egress au niveau hôte reste requis.
- Le désactivation de la galerie publique de templates n'est pas démontrée par la configuration inspectée.

La configuration NPM de staging est présente, activée et limite l'accès aux plages privées avec des en-têtes noindex. Ceci ne prouve pas que le backend CT116 écoute ni que les conteneurs tournent. La règle pare-feu NPM → CT116:80 n'a pas été vérifiée ni appliquée dans cette session.

Le connecteur OpenTerminal a échoué avant exécution (transient-http), donc aucune commande PVE, SSH, Docker ou firewall n'a été exécutée.

**Critère de sortie E2 non satisfait :** stack démarrée dans CT116, ingress firewall vérifié, egress contrôlé, tests de santé et recette QA exécutés.

## 4. E3 — Sauvegarde chiffrée hors-site

**État : BLOQUÉ. Aucun backup de release vérifié.**

Le script staging du dépôt prévoit un mongodump, sauvegarde Redis, snapshot froid des volumes, chiffrement age, transfert rclone et relecture pour vérification SHA-256. Il n'a pas été exécuté.

État des destinations :
- Coolify S3 : aucune destination déclarée.
- Cloudflare R2 : non activé ; l'API indique qu'il faut l'activer dans le tableau de bord.
- Recherche des emplacements Drive portant un nom de backup : aucun résultat sur les deux comptes liés.
- Les stockages ORION et ATLAS sont locaux au même hôte Proxmox ; ATLAS présente en plus un risque SMART documenté. Ils ne constituent pas une destination hors-site.

Le script staging n'archive pas la configuration du bridge MCP ni les bindings chiffrés : ceux-ci nécessitent une sauvegarde séparée et privée.

**Conflit de séquencement à résoudre :** la mission demande un snapshot CT106 et une sauvegarde complète avant E7, mais interdit aussi tout accès à CT106 avant le GO qui ne peut être demandé qu'après E7. Aucun accès CT106 n'a donc été effectué. La sauvegarde fraîche de production doit rester une étape explicite de la fenêtre autorisée après GO, ou faire l'objet d'une autorisation préalable distincte.

**Critère de sortie E3 non satisfait :** destination hors-site choisie, clé de récupération escrowée, archive chiffrée, checksums vérifiés et snapshot demandé autorisé.

## 5. E4 — Restauration réelle et parité

**État : NON EXÉCUTÉ.**

Aucun backup complet n'est disponible pour restauration. Les scripts de restore staging refusent de cibler l'environnement production et exigent un projet de restauration isolé, des volumes vides et une identité age. Leur exécution ne prouverait pas automatiquement la parité métier : une comparaison explicite est requise.

Un seul contrôle Overleaf en lecture seule a donné un point de référence pour une session web connectée ; cela ne couvre pas l'ensemble des comptes et ne démontre ni les hashes de mots de passe, ni la parité des projets/fichiers/historiques, ni la continuité OAuth/MCP.

Les tests des quatre identités shadow via le bridge (auth, list, lecture/écriture synthétique, compile, logs, PDF, historique et continuité OAuth) n'ont pas été exécutés.

**Critère de sortie E4 non satisfait :** restauration d'un backup réel mais privé dans un staging isolé, comparaison des identités/hashes/projets/fichiers/historique/collaborateurs et tests bridge multi-identité.

## 6. E5 — Compilation

**État : garde-fou présent, mode accepté non validé.**

Le worker isolé n'est pas implémenté. Le profil de déploiement force actuellement le refus d'exécution non fiable et désactive les conversions. Les documents du dépôt avertissent que la désactivation du sandbox peut sélectionner une exécution locale sans frontière sibling-container, et interdisent d'exposer le socket Docker au web.

Le mode dégradé demandé (latexmk natif, sandbox OFF, accès limité aux seuls utilisateurs de confiance) n'est pas prouvé ni enforced dans le déploiement. Aucun contournement du garde-fou n'a été appliqué.

**Critère de sortie E5 non satisfait :** démontrer une politique effective d'accès de compilation limitée aux comptes autorisés, sans accès non fiable, et tester les moteurs requis en staging. À défaut, conserver le refus de compilation.

## 7. E6 — Migration à blanc et rollback

**État : NON EXÉCUTÉ.**

Aucune restauration complète n'a été faite sur CT116 ; par conséquent, la migration exacte ne peut pas être chronométrée. Le runbook de rollback existe, mais aucune répétition n'a prouvé le retour à l'ancienne instance avec les données et le proxy cohérents.

Le rollback prévu doit conserver l'instance candidate et ses volumes, arrêter ses écritures, restaurer l'image et la configuration précédentes, restaurer les snapshots MongoDB/fichiers cohérents si un changement de schéma a eu lieu, puis repointer le proxy vers l'ancien service et vérifier login, projets, fichiers, compilation, permissions et MCP.

**Critère de sortie E6 non satisfait :** chronométrer une migration staging reproductible et démontrer le rollback jusqu'aux tests fonctionnels.

## 8. E7 — readiness, risques, fenêtre et décision

**Décision : NO-GO.**

Risques bloquants :
1. Pas de CI verte sur le SHA actuel ; dernière CI rouge sur une dépendance verrouillée.
2. Pas d'image GHCR immuable pullable, de SBOM, de scan ni de provenance confirmés.
3. Pas de stack CT116 réellement démarrée ni de pare-feu/egress staging démontré.
4. Pas de sauvegarde chiffrée hors-site ni de restauration réelle prouvée.
5. Pas de parité multi-utilisateur/MCP/OAuth démontrée.
6. Pas de mode de compilation dégradé avec contrôle d'accès prouvé ; worker isolé absent.
7. Pas de répétition chronométrée du cutover/rollback.
8. Galerie de templates publique non vérifiée.

**Durée de maintenance : non mesurée.** Il n'existe pas encore de répétition staging permettant de fournir une durée fiable. Ne pas annoncer une fenêtre de production sur la base de cette estimation absente.

**Plan de rollback :** conserver CT106 intact ; en cas d'échec après une future bascule autorisée, geler les écritures sur la candidate, préserver ses logs/volumes, restaurer image/config et le point de restauration de données cohérent correspondant, repointer NPM vers l'ancien service, puis vérifier login, projet, édition, compilation, historique et MCP. Ce plan n'a pas été exécuté.

## 9. Garde-fous et actions interdites maintenus

- Aucun changement de route NPM production ou de CT106 avant GO explicite dans le chat.
- Aucun secret, dump, token, cookie, clé, .env ou binding MCP n'est inclus dans ce document.
- Aucun volume, backup, snapshot ou ancien conteneur n'a été supprimé.
- Aucun fichier .github/** n'a été modifié.
- Aucune case ROADMAP n'a été cochée au titre d'une preuve absente.

**Ce document est un rapport de blocage/NO-GO, pas une autorisation de cutover.**
