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

Les règles sont gelées après chaque passage du corpus témoin. Les changer demande un nouveau corpus, écrit avant.

## Banc d'essai

| Fichier | Rôle |
|---|---|
| `banc/arbitre.ts` | juge de conformité écrit à part, n'importe rien du noyau |
| `banc/adversaires.ts` | adversaire scripté (plancher codé) ou modèle (plancher dans le prompt) |
| `banc/tournoi.ts` | sept profils d'adversaire, négociations générées, graines de réglage et graines témoins séparées |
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
| `tests/noyau.comportement.test.ts` | concessions, contreparties, escalades, clôture, journal, reprise, export, 23 mandats mal formés |
| `tests/agents.test.ts` | non-interférence, modèle hostile, rédaction fermée, loyauté du prompt de A, scores publiés |
| `tests/banc.test.ts` | scénarios, statistiques, chaîne complète contre un faux serveur Ollama, reprise, clé jamais écrite |
| `tests/build.test.mjs` | `dist/` à jour et autonome, chiffres affichés identiques aux résultats, aucune donnée personnelle |
| `tests/e2e/` | parcours bureau et mobile, modèle hostile dans la page, dix scénarios à l'écran |
| `scripts/mutants.mjs` | 36 fautes injectées une à une |
