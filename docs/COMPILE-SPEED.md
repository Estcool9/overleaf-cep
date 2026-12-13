# Accélérer la compilation : pistes

Document d'idées, non validé. Rien ici n'est implémenté. Les chiffres cités doivent être mesurés sur l'instance avant toute décision. Voir aussi le [backlog](FEATURE-BACKLOG.md), sections A et B.

## Ce que l'on ne peut pas faire

- **Compiler un seul document en multithread.** pdfTeX, XeTeX et LuaTeX traitent un document en séquence : chaque page peut dépendre de ce qui précède (références, numérotation, flottants). Ajouter des cœurs accélère plusieurs projets en parallèle, pas un projet.
- **Réécrire le moteur en Rust.** Il faudrait reproduire exactement le comportement de TeX et de milliers de paquets. Aucune version de production n'existe à notre connaissance.

## Alternatives en Rust

| Outil | Remarque |
|---|---|
| Typst | Système de composition en Rust, rapide, compilation incrémentale. Pas compatible LaTeX : les classes, modèles et l'intégration actuels ne s'appliquent pas. Piste pour de nouveaux documents seulement. |
| Tectonic | Distribution XeTeX empaquetée. Simplifie les paquets, mais même moteur, donc pas plus rapide. |

## Leviers réels, par ordre d'intérêt

1. **Processeur plus rapide par cœur.** Seul levier matériel efficace en mono-cœur. Compiler sur un hôte aux meilleures performances par cœur que l'hôte actuel. À mesurer avec un projet réel.
2. **Figures externalisées et mises en cache.** Dans un bac à sable de compilation, `shell-escape` peut être autorisé : TikZ et PGFPlots produisent des PDF de figures, compilables en parallèle sur plusieurs cœurs et réutilisés aux recompilations suivantes. Condition : backlog A1 à A3.
3. **Figures précalculées.** Remplacer des courbes calculées à chaque compilation par des tables de points. Un essai A/B sur un projet de 21 pages a donné environ 33 % de temps en moins (mesure d'appel complète, réseau compris).
4. **Préambule précompilé.** Un fichier de format (`.fmt`) évite de recharger de nombreux paquets à chaque compilation. Utile pour les gros préambules ; à valider avec `latexmk` et le bac à sable.
5. **Document découpé.** `\includeonly` ou compilation d'un chapitre isolé pendant la rédaction.
6. **Réduire le travail.** Images moins lourdes, mode brouillon, moins de passes de bibliographie, rester en pdfLaTeX plutôt qu'en LuaLaTeX quand c'est possible.
7. **Compilation dans le navigateur (WebAssembly).** Utiliserait le processeur de chaque utilisateur. Expérimental, limité sur les paquets disponibles : piste lointaine.

## Ce qui n'aide pas

- Plus de processeurs ou de mémoire pour un seul projet.
- Déplacer les fichiers de compilation en mémoire volatile : un test sur un projet de 21 pages a donné 2,73 s sur disque contre 2,70 s en mémoire.
- Activer `shell-escape` globalement hors bac à sable.

## À mesurer avant de décider

- Durée de compilation par projet et par moteur, avant et après chaque changement.
- Part de la durée due aux figures, aux images, à la bibliographie et au chargement des paquets.
- Concurrence réelle : le nombre de compilations simultanées pour le groupe d'utilisateurs.
