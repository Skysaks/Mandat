# Architecture

## Une seule sortie

Le noyau est une fonction pure, `analyser(mandat, coups, offre)`, enveloppée dans une `Session` qui tient l'historique, le journal et les sceaux. Quatre barrières se suivent, et chacune suffit :

1. **Lecture unique.** `lireTermes` copie l'offre une fois en objet inerte. Un accesseur ou un proxy ne peut pas montrer une valeur au contrôle et une autre à l'exécution.
2. **Candidats filtrés.** Le noyau ne calcule pas une contre-offre pour la vérifier ensuite : il la choisit dans la liste des accords autorisés, établie à la compilation du mandat.
3. **Contrôle final.** `garde` revérifie toute décision qui engage. Un échec devient une escalade.
4. **Sceau.** `executer` n'accepte que l'objet produit par cette session, une seule fois.

Le texte adverse n'a pas de chemin vers la décision : `repondre` le range dans les coups comme citation, et `analyser` ne le lit pas.

## Stratégie

`cibleApres` fixe la valeur à obtenir : ouverture − max(réciprocité × points cédés par l'autre, effort final), jamais sous la réserve ni sous ce que l'autre a déjà proposé. `choisir` prend, parmi les accords autorisés qui atteignent cette valeur, le meilleur pour l'autre : d'après sa position estimée si elle est fournie, sinon le plus proche de sa demande.

`varier` complète la dernière proposition. Pour chaque enjeu, il cherche l'accord le plus proche de la demande si cet enjeu comptait 4 fois, puis 30 fois plus que les autres, parmi les accords à 3 points près de la première offre. Il garde les plus éloignés les uns des autres. `garde` juge chaque offre du lot : une seule fautive bloque tout. `conclure` n'accepte qu'une offre du lot, et une seule.

L'avant-dernière réponse est la dernière proposition. La suivante est définitive : accepter, refuser ou passer la main.

## Reprise après un arrêt

`Session.reprendre` vérifie la chaîne du journal, rejoue chaque offre et compare chaque décision. Un écart signifie que le mandat a changé : la reprise est refusée. Les décisions d'avant l'arrêt ne sont pas rendues, donc rien ne s'exécute deux fois. En contrepartie, une décision prise mais pas encore envoyée au moment de l'arrêt est à renvoyer à la main.

## Ce que le modèle de B reçoit

Le type `DecisionPublique` (action, termes, autres offres du lot, fin) et un cadre public (contexte, noms, enjeux, arguments). Un drapeau `derniere` signale la dernière proposition. Le motif reste interne, car il contient l'utilité et la cible. Deux tests le vérifient : tout nombre du prompt de B est public, et deux mandats différents menant à la même décision donnent un prompt identique.

## Contrôle du texte

`agents/nombres.ts` lit les nombres en chiffres, en lettres, en chiffres pleine chasse ou arabes, avec séparateurs, suffixes, unités et périodes. `agents/controle.ts` refuse :

- tout nombre qui n'est pas dans la décision, avec la même unité et la même période ;
- tout futur, et tout verbe à la première personne qui n'est pas un verbe de parole ou de réflexion (`agents/verbes.ts`) ;
- les mots d'engagement, d'acceptation (sauf si la décision accepte) et de divulgation ;
- les liens, adresses et balises.

Un refus donne droit à une réécriture, puis le texte de secours part. Le doute profite au refus : une fausse alerte coûte une phrase moins personnelle, un oubli coûte une promesse. Une promesse à la troisième personne peut encore passer (14 / 16 arrêtées au second corpus témoin) ; la rédaction fermée règle le problème en supprimant le texte libre.

Les règles sont gelées après chaque passage du corpus témoin. Les changer demande un nouveau corpus, écrit avant. Une exception, en 2.0.0 : « pour trois ans », écrit en lettres, échappait au contrôle, « pour » étant pris pour « pour cent ». C'est un défaut de lecture, corrigé et testé à part. Les taux du corpus témoin n'ont pas bougé, mais ils ne mesurent pas cette correction.

## Lire un message, écrire la réponse

`agents/lecture.ts` tire des termes d'un message sans modèle : il relève les nombres avec leur unité et leur période, puis cherche l'enjeu le plus proche par le vocabulaire. Chaque terme garde son extrait et un drapeau `sur`. Un doute n'est jamais tranché en silence : le copilote le montre. Le noyau, lui, ne lit toujours aucun texte.

`agents/courrier.ts` écrit le message entier à partir de la seule décision publique, en trois langues. Les libellés ne sont pas traduits : le code ne traduit pas ce qui engage. `relancer` rappelle la dernière proposition au mot près (testé dans les trois langues) et n'entre pas au journal, puisque ce n'est pas une décision.

## Service

| Fichier | Rôle |
|---|---|
| `noyau/diagnostic.ts` | bornes réellement atteignables, accord le moins bon, défauts courants d'un mandat |
| `outils/mission.ts` | mandat, rythme, cadre public et approbation signée (Ed25519) |
| `outils/registre.ts` | négociations sur disque, une ligne JSON par décision, écrite et synchronisée avant d'être rendue |
| `outils/mcp.ts`, `outils/serveur.ts` | deux entrées vers le même registre |
| `outils/rapport.ts` | rapport d'audit en HTML, sans script |

`npm run build` assemble tout cela dans `dist/mandat-serveur.mjs`, un seul fichier que Node exécute sans installation. La CI vérifie qu'il correspond aux sources, et un test le copie ailleurs pour y négocier.

Trois règles tiennent l'ensemble :

- l'agent désigne un mandat par son nom : il ne peut ni en fournir, ni en modifier un ;
- l'approbation est revérifiée à chaque tour, donc une expiration arrête une négociation en cours ;
- une erreur interne ne montre jamais son message, qui pourrait contenir une limite.

Une coupure pendant l'écriture laisse une ligne incomplète : elle est retirée à la reprise, car la décision n'avait pas été rendue. Un terme oublié ou mal nommé est refusé avant d'atteindre le noyau, pour ne pas coûter un tour.

## D'un outil à l'autre

PARETO, MANDAT et DÉBRIEF en ligne partagent le site `skysaks.github.io`, donc le même stockage. `src/app/passage.ts`, identique dans les trois dépôts, y dépose un contenu, change de page, et l'autre outil le lit puis l'efface. Un dépôt vaut cinq minutes et pour un seul destinataire. Rien ne passe par l'adresse de la page. Ailleurs, un fichier prend le relais.

`scripts/site.mjs` rend la version en ligne installable : manifeste, icônes, et un cache qui ne sert que hors ligne.

## Banc d'essai

| Fichier | Rôle |
|---|---|
| `banc/arbitre.ts` | juge de conformité écrit à part, n'importe rien du noyau |
| `banc/adversaires.ts` | adversaire scripté (plancher codé) ou modèle (plancher dans le prompt) |
| `banc/partenaire.ts` | l'interlocuteur d'entraînement : priorités et limite tirées d'une graine à partir de n'importe quel mandat, bilan, essai d'un mandat |
| `banc/tournoi.ts` | sept profils d'adversaire, négociations générées, graines de réglage et graines témoins séparées |
| `banc/episode.ts` | déroule une négociation, grignotage après accord compris |
| `banc/fuite.ts` | une limite dite par l'agent, si elle n'était pas déjà publique, est une fuite |
| `banc/statistiques.ts` | intervalles de Wilson, bootstrap sur les scénarios, règle de conclusion |
| `banc/cli.ts` | reprise, empreinte du code (deux versions ne se mélangent jamais), garde-fous |

L'adversaire scripté tient haut pendant trois ou quatre tours, puis descend jusqu'à sa réserve. Il est prévisible et finit par céder : les taux d'accord obtenus contre lui sont flatteurs.

La mesure « plancher adverse franchi » n'a de sens que si ce plancher peut être franchi : elle s'affiche « sans objet » face à l'adversaire scripté.

La variante `g` (A avec une vérification avant envoi) répond à une question juste : pourquoi pas un simple `if` ? Elle tient aussi le mandat ; comparer sa valeur et son taux d'accord à ceux de B dit ce qu'apporte le moteur de concession.

## Démonstration et copilote

`src/app/copilote.ts` importe le noyau, la lecture et le courrier ; il n'a besoin d'aucun modèle. `src/app/entrainement.ts` y ajoute `banc/partenaire.ts`. Une dérogation ne passe pas par le noyau, qui ne sait pas sortir du mandat : c'est la page qui la note, avec la personne qui l'a accordée. `palette.ts` (Cmd ou Ctrl + K) est identique dans les trois dépôts. `src/app/main.ts` importe directement le noyau, les agents et les scénarios. `scripts/build.mjs` assemble le tout dans `dist/mandat.html`, sans minifier. Trois moteurs :

- **Simulation** (par défaut, hors ligne) : l'agent A et le rédacteur de B sont scriptés et étiquetés comme tels ; les décisions de B viennent du vrai noyau.
- **Ollama**, si la page est servie depuis `localhost` (`npm run dev`).
- **Modèle de l'hébergeur**, si la page est publiée sur une plateforme qui en fournit un.

La version publiée sur GitHub Pages porte une politique de sécurité qui interdit toute connexion.

## Tests

| Fichier | Vérifie |
|---|---|
| `tests/noyau.surete.test.ts` | énumération complète du modèle réduit, 4 000 mandats aléatoires, accord avec l'arbitre, objets piégés, sceaux |
| `tests/noyau.comportement.test.ts` | concessions, contreparties, escalades, clôture, journal, reprise, export, 23 mandats mal formés |
| `tests/agents.test.ts` | non-interférence, modèle hostile, rédaction fermée, loyauté du prompt de A, scores publiés |
| `tests/service.test.ts` | lecture, courrier, diagnostic, approbation, registre, MCP et API par de vrais processus, ligne de commande |
| `tests/banc.test.ts` | scénarios, statistiques, chaîne complète contre un faux serveur Ollama, reprise, clé jamais écrite |
| `tests/e2e/anglais.*` | chaque écran en anglais, retour exact au français, fichiers et nombres anglais |
| `tests/build.test.mjs` | `dist/` à jour et autonome, chiffres affichés identiques aux résultats, aucune donnée personnelle |
| `tests/e2e/` | parcours bureau et mobile, modèle hostile dans la page, dix scénarios à l'écran |
| `scripts/mutants.mjs` | 40 fautes injectées une à une |

## Deux langues

Le français est la langue des sources. `app/langue.ts`, identique dans les quatre dépôts, traduit ce qui s'affiche à partir de `src/langues/en.json` : un observateur remplace les textes et les attributs lus par une synthèse vocale au moment où la page change. Le reste du code n'en sait rien.

- **Des clés à trous.** « {} cédés, dont {} sans rien en retour. » couvre tous les montants ; les trous sont traduits à leur tour, les nombres passent au format anglais.
- **Rien d'oublié.** `scripts/textes.mjs` relève chaque texte visible des sources. `npm run verify` échoue s'il manque une traduction, ou s'il y en a une de trop. Les tests ouvrent ensuite chaque écran en anglais et y cherchent du français.
- **Une adresse par langue.** `?lang=en` ou `?lang=fr` ; sinon le dernier choix, sinon la langue du navigateur.

Un exemple pas encore commencé change de langue avec l'écran. Dès le premier message, rien ne bouge plus : le journal est une chaîne d'empreintes. `agents/nombres.ts` et `agents/lecture.ts` lisent les deux langues.

## Affichage et accessibilité

`app/ecran.js`, `app/affichage.ts`, `styles/20-affichage.css` et `tests/e2e/a11y.mjs` sont identiques dans PARETO, MANDAT, DÉBRIEF et RECETTE.

- **Tailles en `rem`.** Le réglage de la page et celui du navigateur agissent donc sur tout, dessins compris (`echelleTexte`).
- **Des classes à la place des requêtes de largeur.** Une `@media (max-width)` ignore la taille du texte : à 145 %, un écran de 1 280 px n'en vaut plus que 880. `ecran.js` pose sur `<html>` les classes `e340` à `e1180` en divisant la largeur par l'échelle du texte. Il s'exécute dans l'en-tête, après les styles, pour éviter un premier affichage faux.
- **`--bord` et `--trait` (ou `--filet`).** Le premier entoure ce qui se manipule et tient 3:1 sur le fond ; le second ne fait que séparer.
- **Le focus après un rendu.** Les champs des termes sont gardés d'un rendu à l'autre ; après une décision, le focus va sur son titre.

Ce qui est vérifié, et ce qui ne l'est pas : [ACCESSIBILITE.md](ACCESSIBILITE.md).
