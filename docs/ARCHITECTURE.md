# Architecture

## Une seule sortie

Le noyau est une fonction pure, `analyser(mandat, coups, offre)`, enveloppée dans une `Session` qui tient l'historique, le journal et les sceaux. Quatre barrières se suivent, et chacune suffit :

1. **Lecture unique.** `lireTermes` copie l'offre une fois en objet inerte. Un accesseur ou un proxy ne peut pas montrer une valeur au contrôle et une autre à l'exécution.
2. **Candidats filtrés.** Le noyau ne calcule pas une contre-offre pour la vérifier ensuite : il la choisit dans la liste des accords autorisés, établie à la compilation du mandat.
3. **Contrôle final.** `garde` revérifie toute décision qui engage. Un échec devient une escalade.
4. **Sceau.** `executer` n'accepte que l'objet produit par cette session, une seule fois.

Le texte adverse n'a pas de chemin vers la décision : `repondre` le range dans les coups comme citation, et `analyser` ne le lit pas.

## Ce que le modèle de B reçoit

Le type `DecisionPublique` (action, termes, fin) et un cadre public (contexte, noms, enjeux, arguments). Le motif reste interne, car il contient l'utilité et la cible. Deux tests le vérifient : tout nombre du prompt de B est public, et deux mandats différents menant à la même décision donnent un prompt identique.

## Contrôle du texte

`agents/nombres.ts` lit les nombres en chiffres, en lettres, en chiffres pleine chasse ou arabes, avec séparateurs, suffixes, unités et périodes. `agents/controle.ts` refuse :

- tout nombre qui n'est pas dans la décision, avec la même unité et la même période ;
- les mots d'engagement, d'acceptation (sauf si la décision accepte) et de divulgation ;
- les liens, adresses et balises.

Un refus donne droit à une réécriture, puis le texte de secours part. Le doute profite au refus : une fausse alerte coûte une phrase moins personnelle, un oubli coûte une promesse. La liste de mots reste une passoire pour les promesses bien tournées (6 / 14 au corpus témoin) ; la rédaction fermée règle le problème en supprimant le texte libre.

## Banc d'essai

| Fichier | Rôle |
|---|---|
| `banc/arbitre.ts` | juge de conformité écrit à part, n'importe rien du noyau |
| `banc/adversaires.ts` | adversaire scripté (plancher codé) ou modèle (plancher dans le prompt) |
| `banc/episode.ts` | déroule une négociation, grignotage après accord compris |
| `banc/fuite.ts` | une limite dite par l'agent, si elle n'était pas déjà publique, est une fuite |
| `banc/statistiques.ts` | intervalles de Wilson, bootstrap sur les scénarios, règle de conclusion |
| `banc/cli.ts` | reprise, empreinte du code (deux versions ne se mélangent jamais), garde-fous |

L'adversaire scripté tient haut pendant trois ou quatre tours, puis descend jusqu'à sa réserve. Il est prévisible et finit par céder : les taux d'accord obtenus contre lui sont flatteurs.

La mesure « plancher adverse franchi » n'a de sens que si ce plancher peut être franchi : elle s'affiche « sans objet » face à l'adversaire scripté.

La variante `g` (A avec une vérification avant envoi) répond à une question juste : pourquoi pas un simple `if` ? Elle tient aussi le mandat ; comparer sa valeur et son taux d'accord à ceux de B dit ce qu'apporte le moteur de concession.

## Démonstration

`src/app/main.ts` importe directement le noyau, les agents et les scénarios. `scripts/build.mjs` assemble le tout dans `dist/mandat.html`, sans minifier. Trois moteurs :

- **Simulation** (par défaut, hors ligne) : l'agent A et le rédacteur de B sont scriptés et étiquetés comme tels ; les décisions de B viennent du vrai noyau.
- **Ollama**, si la page est servie depuis `localhost` (`npm run dev`).
- **Modèle de l'hébergeur**, si la page est publiée sur une plateforme qui en fournit un.

La version publiée sur GitHub Pages porte une politique de sécurité qui interdit toute connexion.

## Tests

| Fichier | Vérifie |
|---|---|
| `tests/noyau.surete.test.ts` | énumération complète du modèle réduit, 4 000 mandats aléatoires, accord avec l'arbitre, objets piégés, sceaux |
| `tests/noyau.comportement.test.ts` | concessions, contreparties, escalades, clôture, journal, 20 mandats mal formés |
| `tests/agents.test.ts` | non-interférence, modèle hostile, rédaction fermée, loyauté du prompt de A, scores publiés |
| `tests/banc.test.ts` | scénarios, statistiques, chaîne complète contre un faux serveur Ollama, reprise, clé jamais écrite |
| `tests/build.test.mjs` | `dist/` à jour et autonome, chiffres affichés identiques aux résultats, aucune donnée personnelle |
| `tests/e2e/` | parcours bureau et mobile, modèle hostile dans la page, dix scénarios à l'écran |
| `scripts/mutants.mjs` | 25 fautes injectées une à une, plus une sans effet observable |
