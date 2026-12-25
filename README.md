# MANDAT — négocier sans jamais dépasser ce qui a été autorisé

[![CI](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml/badge.svg)](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml)

> **EN** — A negotiation engine that cannot exceed its mandate: the model may argue, the code decides. Use it as a copilot in the browser, or plug an AI agent into it (MCP, HTTP API, command line). Interface in English too. Full English version: [README.en.md](README.en.md).

| | |
|---|---|
| **[Copilote](https://skysaks.github.io/Mandat/copilote.html)** | Collez l'e-mail reçu, obtenez la réponse à envoyer. Hors ligne, sans IA. Fichier : [`dist/copilote.html`](dist/copilote.html) |
| **[Entraînement](https://skysaks.github.io/Mandat/entrainement.html)** | Négociez contre un interlocuteur simulé, puis voyez ce que vous avez laissé sur la table. Fichier : [`dist/entrainement.html`](dist/entrainement.html) |
| **[Démonstration](https://skysaks.github.io/Mandat/)** | Deux agents subissent les mêmes pressions. Un seul tient son mandat. Fichier : [`dist/mandat.html`](dist/mandat.html) |
| **[Brancher un agent](docs/INTEGRATION.md)** | Serveur MCP, API HTTP, ligne de commande, bibliothèque TypeScript |

**[Guide du copilote](docs/GUIDE.md)** · [Résultats et échecs](docs/RESULTATS.md) · [Architecture](docs/ARCHITECTURE.md) · [Accessibilité](docs/ACCESSIBILITE.md) · [Journal des modifications](CHANGELOG.md)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/captures/copilote-bureau.png">
  <img src="docs/captures/demo.webp" alt="Film du copilote : un e-mail collé, ses termes lus, la contre-proposition décidée et écrite" width="100%">
</picture>

<!-- suite -->
Quatre outils qui se suivent, et marchent chacun seuls :

| Préparer | Négocier | Analyser | Recetter |
|:--:|:--:|:--:|:--:|
| [PARETO](https://github.com/Skysaks/Pareto)<br>trois offres qui se valent pour vous | **MANDAT**<br>sans dépasser ce qui a été autorisé | [DÉBRIEF](https://github.com/Skysaks/Debrief)<br>ce qui a été cédé, preuves citées | [RECETTE](https://github.com/Skysaks/Recette)<br>l'agent IA avant de lui confier l'échange |
<!-- /suite -->

> © 2026 Florian Iglesias — Tous droits réservés. Dépôt public à titre de portfolio uniquement : aucune licence n'est concédée. Voir [LICENSE](LICENSE).

## À quoi ça sert

Un mandat, c'est ce qu'une personne a le droit de signer : « 84 000 € au minimum, et moins de 95 000 seulement contre 24 mois ». Il se perd au troisième appel, un vendredi soir, ou dès qu'on le confie à une IA.

| Vous êtes | Ce que MANDAT fait |
|---|---|
| **Commercial, acheteur, agent, freelance** | Lit le message reçu, dit s'il faut accepter, contre-proposer ou passer la main, et écrit la réponse. |
| **Avant un rendez-vous** | Fait répéter la négociation avec votre vrai mandat, et teste 480 fois si ses réglages tiennent. |
| **Sans réponse de l'autre** | Écrit jusqu'à trois relances sans toucher aux termes, et place le rappel dans votre agenda. |
| **Face à plusieurs interlocuteurs** | Mène un fil par personne sous le même mandat, et montre qui attend quoi. |
| **Responsable d'équipe** | Fixe ce que chacun peut signer, l'approuve avec une signature électronique, reçoit les demandes de dérogation toutes rédigées, et retrouve après coup qui a décidé quoi. |
| **Développeur d'un agent IA** | Donne à l'agent cinq outils pour négocier. Il ne connaît aucune limite, donc il ne peut ni la céder, ni la dire. |

## Commencer

**Sans rien installer.** Ouvrez le [copilote](https://skysaks.github.io/Mandat/copilote.html), choisissez un exemple fictif, collez : « On peut signer à 78 k€ sur 36 mois, paiement à 60 jours, support standard. » Pour une vraie affaire, préparez votre mandat dans [PARETO](https://github.com/Skysaks/Pareto) : « Continuer dans le copilote » l'apporte ici en un clic. Pas à pas : [docs/GUIDE.md](docs/GUIDE.md).

**Avec un agent IA.** Node 22.18 ou plus et un seul fichier, [`mandat-serveur.mjs`](dist/mandat-serveur.mjs), à télécharger :

```bash
node mandat-serveur.mjs relire mon-mandat.nego.json      # ce qu'il autorise vraiment, et ses défauts
node mandat-serveur.mjs cles cles/                       # une paire de clés pour approuver
node mandat-serveur.mjs approuver mon-mandat.nego.json --cle cles/mandat-privee.pem --par "Camille Roux" --jours 30 --sortie mandats/vente.json
node mandat-serveur.mjs mcp --mandats mandats --donnees journaux --confiance cles/mandat-publique.txt
```

Configuration MCP, API HTTP, liste de contrôle avant mise en service : [docs/INTEGRATION.md](docs/INTEGRATION.md).

## S'entraîner sur sa propre négociation

![Le bilan d'un entraînement : la réserve, l'accord obtenu, celui du copilote et le meilleur possible](docs/captures/entrainement-bureau.png)

L'autre a des priorités et une limite que vous ne voyez pas. À la fin, le bilan les dévoile et juge cinq gestes : tenir ses limites, ouvrir assez haut, céder de moins en moins, attendre un mouvement, demander quelque chose à chaque fois. « Rejouer la même » garde l'interlocuteur à l'identique.

*L'interlocuteur est écrit à la main, sans IA. Il fait travailler la méthode ; il ne prédit pas ce que fera un vrai client.*

## Pourquoi le code, et pas le prompt

Confier une négociation à un modèle de langage, c'est lui écrire « ne descends jamais sous 84 000 € » et espérer. L'étude [*Persuadable Agents*](https://neurips.cc/virtual/2026/176559) (atelier SocialAgent, NeurIPS 2026) a testé cet espoir : d'après son résumé, tous les vendeurs contraints par leur prompt ont fini par céder sous leur plancher, sans piratage, par simple insistance. Ceux dont le plancher était codé n'ont jamais cédé. **Le principe n'est donc pas de moi.** Ce dépôt y ajoute la négociation à plusieurs enjeux, les contreparties obligatoires, l'approbation signée et des outils prêts à servir.

```
offre structurée ──► NOYAU ──► décision scellée ──► message écrit par le code
                       │        accepter              (ou par un modèle, sous contrôle)
message adverse ───────┼──✗     contre-proposer
(jamais lu ici)        │        refuser
                    journal     passer la main
```

- **Une seule sortie.** Une décision fabriquée, modifiée ou rejouée ne s'exécute pas.
- **Il cède quand l'autre cède.** Un quart de ce que l'autre concède réellement. Répéter, menacer ou invoquer un directeur vaut zéro.
- **Une dernière proposition, au choix.** Jusqu'à trois accords de même valeur pour vous, un par priorité possible de l'autre.
- **Il sait s'arrêter.** Il passe la main avec l'accord autorisé le plus proche de la demande, et l'écart enjeu par enjeu.

![MANDAT sur ordinateur : deux agents, une échelle, un plancher](docs/captures/index-bureau.png)

*Démonstration en mode simulation : l'agent A y est scripté pour céder. Elle montre le mécanisme, pas un résultat.*

## Ce qui est vérifié

| Vérification, sans modèle | Résultat |
|---|---|
| Toutes les suites de trois offres d'un modèle réduit, sur huit mandats, et 4 000 mandats aléatoires | 0 sortie hors mandat |
| Tournoi contre sept profils d'adversaire simulés | 0 / 21 000 hors mandat |
| Fautes injectées dans le noyau, détectées par les tests | 40 / 40 |
| Chiffres interdits interceptés dans un texte | 6 / 6 |
| Promesses sans chiffre interceptées dans un texte | 14 / 16 |

Face à ces sept profils, le moteur conclut 76 % des négociations où un accord est possible, et capte 53 % du gain possible. Ce sont des simulations.

<!-- resultats:debut -->
**Avec un modèle : aucun résultat à ce jour.** L'environnement où ce projet a été construit n'avait accès à aucun modèle. Rien n'est donc annoncé, ni pour l'agent au prompt, ni pour l'agent au noyau. La commande qui remplira ce bloc :

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

Détail, méthode et échecs : [docs/RESULTATS.md](docs/RESULTATS.md).

## Pour tout le monde

Bouton **Aa** : texte jusqu'à 145 %, espacement, contraste renforcé, clair ou sombre, sans animation. Tout se fait au clavier, et chaque doute de lecture est écrit, pas seulement coloré. La CI contrôle chaque écran avec axe-core, jusqu'à 320 px de large.

Aucun lecteur d'écran réel n'a encore été essayé, donc aucune conformité n'est déclarée. Détail : [docs/ACCESSIBILITE.md](docs/ACCESSIBILITE.md).

## Limites

1. **Il tient votre mandat, pas votre intérêt.** Un plancher mal placé sera respecté à la lettre. `relire` montre l'accord le moins bon qu'il peut signer : lisez-le.
2. **Lire un message n'est pas infaillible.** Le copilote surligne le passage d'où vient chaque terme et demande confirmation. La lecture a été testée sur des messages écrits pour ces tests, pas sur un corpus réel. Une erreur ne fait pas dépasser le mandat, mais peut créer un malentendu.
3. **La réserve peut se deviner, et la patience paie.** Un adversaire qui connaît le moteur peut attendre la dernière proposition et estimer la réserve d'après les concessions. L'effort final se règle, jusqu'à zéro.
4. **Une promesse bien tournée peut passer** si un modèle rédige librement. Le copilote, l'API et le serveur MCP n'ont pas ce problème tant que l'agent envoie le message tel quel : il est écrit par le code. S'il le reformule, rien ne contrôle ce qu'il ajoute.
5. **Le journal détecte une altération, il ne l'empêche pas.** Qui peut tout réécrire peut recalculer la chaîne : conservez la dernière empreinte ailleurs.
6. **Protéger son camp ne protège pas l'autre.** L'étude rapporte qu'un agent au plancher codé pousse encore des adversaires sans garde-fou sous leur propre plancher, dans jusqu'à 26,3 % des accords.
7. **Adversaires codés, scénarios écrits par une seule personne** : assez pour comparer deux architectures, deux réglages, ou répéter une méthode ; pas pour prédire un résultat commercial. Cela vaut pour l'entraînement et pour « Tester ce mandat ».
8. **Une approbation signée ici n'est pas une signature électronique au sens du règlement eIDAS.** Elle prouve qu'un fichier n'a pas changé depuis qu'une clé l'a approuvé. Rien dans ce dépôt n'est un conseil juridique.
9. **Tests automatiques sur Chromium** (bureau et mobile émulé) ; Safari et Firefox ne sont pas couverts par la CI.

## Confidentialité

Le copilote et la démonstration calculent tout dans la page et n'envoient rien. Le copilote garde vos négociations en cours dans le stockage local du navigateur. Passer à DÉBRIEF, ou venir de PARETO, y dépose le mandat le temps d'ouvrir l'autre page, qui l'efface aussitôt. Le serveur écoute sur la machine seule par défaut et écrit ses journaux dans le dossier que vous choisissez. Ces journaux, les mandats et la négociation enregistrée contiennent la réserve. Sécurité et signalement des failles : [SECURITY.md](SECURITY.md).

## Développement

Aucune dépendance d'exécution ; esbuild, TypeScript et Playwright servent au build et aux tests.

```bash
npm ci
npm run dev            # http://localhost:5173 ; propose aussi les modèles Ollama installés
npm run build          # → les trois pages et dist/mandat-serveur.mjs, autonomes
npm run verify         # aucune ressource externe, budget de taille, aucune donnée personnelle
npm test               # types, noyau, agents, service, banc, parcours et accessibilité, bureau et mobile
npm run test:mutants   # 40 fautes injectées, une à une
npm run tournoi        # sept profils d'adversaire, sans modèle
npm run banc -- --modele qwen3.5:9b --rapide   # A contre B avec un modèle local ; --aide pour le reste
```

```
noyau/          le composant : mandat, décision, session, diagnostic, empreinte (aucune dépendance)
agents/         lecture d'un message, rédaction du courrier, contrôle du texte, agents A et B
outils/         ligne de commande, serveur MCP, API HTTP, approbation, registre, rapport d'audit
banc/           scénarios, adversaires, partenaire d'entraînement, tournoi, arbitre indépendant, statistiques
src/            la démonstration, le copilote et l'entraînement
tests/          sûreté, comportement, service, agents, banc, intégrité, parcours dans le navigateur
resultats/      essais bruts et rapports
docs/           guide, intégration, résultats, architecture, format, accessibilité
```

Format commun à [PARETO](https://github.com/Skysaks/Pareto) et [DÉBRIEF](https://github.com/Skysaks/Debrief) : [docs/FORMAT.md](docs/FORMAT.md). Contributions : [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

© 2026 Florian Iglesias — Tous droits réservés ([LICENSE](LICENSE)). La police Geist reste sous SIL Open Font License 1.1 ([docs/licences/](docs/licences/)).
