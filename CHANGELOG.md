# Journal des modifications

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions datées.

## [2.4.1] — 2026-12-31

### Sécurité

- **Service : 120 requêtes par minute et par jeton.** Au-delà, réponse 429 avec l'attente. Les appels sans jeton valable ont un budget séparé : ils ne peuvent pas bloquer l'agent.
- **Banc d'essai : les redirections sont refusées.** Une adresse de modèle qui redirige aurait pu emporter les consignes vers un autre serveur.

## [2.4.0] — 2026-12-25

### Ajouté

- **Interface complète en anglais** : écrans, messages, aide, fichiers produits et format des nombres. Elle suit la langue du navigateur ; bouton **FR / EN** en haut, ou dans **Aa** sur téléphone.
- Le copilote **lit les messages en anglais** : montants, durées, conversions, options, négations.
- [Guide d'utilisation en anglais](docs/GUIDE.en.md), captures et démonstration filmée dans les deux langues.
- Dans **Aa**, « Les quatre outils » : un lien vers chacun.
- Formulaires de signalement et de suggestion, en français et en anglais.

### Corrigé

- Les montants des lettres en anglais s'écrivent « €82,000 ».

## [2.3.0] — 2026-12-25

### Ajouté

- **[Entraînement](docs/GUIDE.md#sentraîner-avant)** : négocier contre un interlocuteur simulé, avec un exemple ou son propre mandat. Cinq styles, trois difficultés. Le bilan montre ce que l'autre aurait accepté, ses priorités, ce qu'aurait obtenu le copilote, et cinq critères de méthode avec les faits.
- **Tester ce mandat** : 120 négociations simulées pour chacun des quatre réglages de l'effort final, et le réglage à prendre s'il y a mieux.
- **Demande de dérogation** : quand leur offre sort du mandat, le message pour le responsable est prêt. Sa réponse est enregistrée avec son nom ; accordée, elle conclut l'affaire et le dit partout.
- **Chercher une action** : Cmd ou Ctrl + K, ou depuis le bouton Aa sur téléphone. Négociations, exemples, langue, fichiers.

## [2.2.0] — 2026-12-24

### Ajouté

- Bouton **Aa** : taille et espacement du texte, contraste renforcé, couleurs, animations, étapes d'utilisation et définitions des mots du métier. Réglages communs à PARETO, MANDAT et DÉBRIEF en ligne.
- « Une fois envoyé, que s'est-il passé ? » : ils ont répondu, ils acceptent, pas de réponse. Chaque choix n'affiche que ce qui sert alors.
- Le fil : chaque échange, et ce que valait chacune de leurs offres.
- Contrôles d'accessibilité dans la CI (axe-core, 320 px, texte à 145 %, contraste renforcé, clavier seul) et [état des lieux](docs/ACCESSIBILITE.md).

### Modifié

- Conclure un accord demande de relire ses termes.
- La langue du message se choisit à côté du message. Fichiers et analyse regroupés, avec ce que chacun contient.
- Contours plus contrastés, textes plus grands, cibles d'au moins 44 px au doigt.

### Corrigé

- Au clavier, corriger un terme lu ne fait plus perdre la place dans la page.
- Démonstration : ordre des titres et zones de la page.

## [2.1.0] — 2026-12-24

### Ajouté

- Relances : jusqu'à trois messages qui rappellent la même proposition au mot près, en trois langues, et un rappel d'agenda.
- Plusieurs interlocuteurs sous un même mandat, chacun dans son fil. L'accueil montre qui attend une réponse et depuis quand.
- Passage direct depuis PARETO, mandat et offre reçue compris, et vers DÉBRIEF, échange et mandat ensemble.
- `dist/mandat-serveur.mjs` : ligne de commande, serveur MCP et API en un seul fichier, sans installation.
- Version en ligne installable sur téléphone et utilisable hors ligne.

### Modifié

- Une offre saisie sans message est notée comme telle au journal.

### Corrigé

- Échange pour DÉBRIEF : quand le mandat venait de PARETO, les messages de l'autre partie étaient attribués à un nom inconnu, et DÉBRIEF les écartait.

## [2.0.0] — 2026-12-24

### Ajouté

- **Copilote** : une seconde page où l'on colle le message reçu pour obtenir la décision et la réponse à envoyer. Hors ligne, sans modèle.
- **Serveur MCP** et **API HTTP** (OpenAPI 3.1) : un agent négocie sans connaître une seule limite.
- **Approbation signée** d'un mandat, avec durée de validité, revérifiée à chaque tour.
- Négociations conservées sur disque, reprises après un arrêt, envois répétés sans effet double.
- Lecture des termes dans un message, chacun avec son passage d'origine. Message complet écrit par le code, en français, anglais ou espagnol.
- Diagnostic d'un mandat : ce qu'il autorise vraiment, l'accord le moins bon, les défauts courants.
- Rapport d'audit imprimable. Ligne de commande `npm run mandat`.
- Guide du copilote et guide d'intégration, en français et en anglais pour ce dernier.

### Modifié

- Résultats et échecs déplacés dans `docs/RESULTATS.md`.

### Corrigé

- « pour trois ans », durée écrite en lettres, échappait au contrôle du texte : « pour » était pris pour « pour cent ».

## [1.2.0] — 2026-12-24

### Ajouté

- Dernière proposition multiple : jusqu'à trois accords de même valeur pour le mandat, un par priorité possible de l'autre. Accords conclus : 76 % contre 71 % sur les sept profils, gain capté : 53 % contre 48 %.
- `conclure` précise l'offre choisie ; un accord jamais proposé est refusé.
- Tournoi : adversaire exigeant, qui refuse une dernière proposition trop juste pour lui.
- Quatre fautes de plus dans le test de mutation.

### Modifié

- Un journal commencé avec la 1.1.0 se reprend avec `variantes: 1` : la dernière proposition n'y était pas multiple.

## [1.1.0] — 2026-12-24

### Ajouté

- Tournoi contre sept profils d'adversaire, sur des négociations générées, avec graines témoins séparées.
- Dernière proposition avant décision finale, signalée comme telle.
- Reprise d'une négociation depuis son journal, avec contrôle du mandat.
- Dossier d'escalade : accord autorisé le plus proche et écart enjeu par enjeu.
- Export nego/1 pour DÉBRIEF, message envoyé compris ; estimation de l'autre partie venue de PARETO, en option.
- Le banc choisit seul le modèle Ollama s'il n'y en a qu'un.

### Modifié

- Concessions proportionnelles à celles de l'autre, à la place d'un compteur de tours : `reciprocite` et `effort_final` remplacent `courbe`.
- Contrôle du texte : le rédacteur ne peut que parler, jamais agir. 14 promesses sur 16 arrêtées sur un nouveau corpus témoin, contre 1 sur 16.
- Un mandat trop fin élargit sa grille au lieu d'être refusé, et les seuils des contreparties sont toujours explorés.

### Corrigé

- Le signe des nombres négatifs était perdu par le contrôle du texte.

## [1.0.0] — 2026-12-23

### Ajouté

- Noyau de décision TypeScript sans dépendance : limites, contreparties obligatoires, réserve, escalade, journal chaîné, décisions scellées.
- Deux agents (limites dans le prompt, limites dans le code) et une variante témoin.
- Contrôle du texte : nombres en chiffres et en lettres, engagements, acceptations, divulgations ; rédaction fermée en option.
- Dix scénarios fictifs au format nego/1 et cinq tactiques adverses.
- Banc d'essai pour Ollama et les API compatibles, avec reprise, intervalles de confiance et règle de conclusion fixée d'avance.
- Démonstration « Fais craquer l'agent », en un fichier autonome.
- Tests exhaustifs sur modèle réduit, aléatoires à graine, injection de fautes, parcours bureau et mobile ; CI et publication GitHub Pages.
