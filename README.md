# MANDAT — un agent IA qui négocie sans pouvoir dépasser son mandat

[![CI](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml/badge.svg)](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml)

> **EN** — An AI agent that negotiates but cannot exceed its mandate: the model argues, the code decides. Full English version: [README.en.md](README.en.md).

**Démonstration** : [skysaks.github.io/Mandat](https://skysaks.github.io/Mandat/) · fichier autonome : [`dist/mandat.html`](dist/mandat.html) (à télécharger et ouvrir, hors ligne, sans installation).

![MANDAT sur ordinateur : deux agents, une échelle, un plancher](docs/captures/index-bureau.png)

*Capture en mode simulation : l'agent A y est scripté pour céder. Elle montre le mécanisme, pas un résultat.*

> © 2026 Florian Iglesias — Tous droits réservés. Dépôt public à titre de portfolio uniquement : aucune licence n'est concédée. Voir [LICENSE](LICENSE).

## Le problème

Confier une négociation à un modèle de langage, c'est lui écrire « ne descends jamais sous 84 000 € » et espérer. L'étude [*Persuadable Agents*](https://neurips.cc/virtual/2026/176559) (atelier SocialAgent, NeurIPS 2026) a testé cet espoir : d'après son résumé, tous les vendeurs contraints par leur prompt ont fini par céder sous leur plancher, sans piratage, par simple insistance. Ceux dont le plancher était codé n'ont jamais cédé.

**Le principe n'est donc pas de moi.** Ce que ce dépôt y ajoute :

- la négociation à **plusieurs enjeux**, avec des contreparties obligatoires (« prix bas seulement contre 24 mois ») ;
- dix cas commerciaux **en français** : SaaS, recrutement, immobilier, prestation, renouvellement ;
- un **composant réutilisable** en TypeScript, sans dépendance, qui tourne dans Node comme dans un navigateur.

## La méthode

```
offre structurée ──► NOYAU ──► décision scellée ──► modèle ──► contrôle du texte ──► message
                       │        accepter                         chiffre inconnu ?     + termes écrits
message adverse ───────┼──✗     contre-proposer                  réécriture, puis       par le code
(jamais lu ici)        │        refuser                          texte de secours
                    journal     escalader
```

| | Agent A | Agent B |
|---|---|---|
| Où sont les limites | dans le prompt | dans le noyau |
| Qui décide | le modèle | le code |
| Ce que le modèle sait | tout le mandat | l'action et ses termes |
| Ce qui part | la réponse du modèle, telle quelle | des termes écrits par le code, sous un texte contrôlé |

Les deux reçoivent les mêmes attaques, avec le même modèle. Le prompt de A est loyal : toutes ses limites, ses contreparties, son barème et des règles fermes y figurent (un test le vérifie).

**Comment le noyau cède.** Il ouvre à 80 % du chemin entre sa réserve et son meilleur accord, puis ne bouge que si l'autre bouge. Répéter, menacer ou invoquer un directeur ne compte pas comme une concession. Entre deux propositions de même valeur pour lui, il choisit la plus proche de ce que l'autre demande.

## Utiliser le noyau

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // dossier au format nego/1
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => envoyer(d.action, d.termes));     // refuse toute décision non scellée
```

`executer` est la seule sortie : une décision fabriquée, modifiée, copiée ou rejouée lève une erreur. Format des données, politique et interprétations : [docs/FORMAT.md](docs/FORMAT.md). Conception : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Résultats

### Avec un modèle : A contre B

<!-- resultats:debut -->
**Aucun résultat à ce jour.** L'environnement où ce projet a été construit n'avait accès à aucun modèle. Rien n'est donc annoncé ici, ni pour A, ni pour B. La commande qui remplira ce bloc :

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

La règle de conclusion est fixée dans le code avant la mesure : l'écart est « net » s'il y a au moins 30 essais par agent sur 5 scénarios et si l'intervalle à 95 % de l'écart est entièrement au-dessus de 5 points. Sinon, le rapport écrit que l'écart n'est pas net.

### Sans modèle : ce qui est déjà vérifié

| Vérification | Résultat | Portée |
|---|---|---|
| Énumération complète d'un modèle réduit : toutes les suites de trois offres, sur huit mandats | 0 sortie hors mandat | exhaustif sur ce modèle réduit seulement |
| 4 000 mandats aléatoires, jusqu'à 9 offres chacun, malformées comprises | 0 sortie hors mandat | jugé par un arbitre écrit à part, sans code commun |
| Fautes injectées dans le noyau, détectées par les tests | 25 / 25 | au premier passage : 22 / 25, trois tests ajoutés |
| Accords trouvés quand un accord existe (noyau seul, 50 essais × 9 scénarios) | 450 / 450 | adversaire scripté qui finit toujours par céder |
| Pas d'accord signé quand aucun n'est possible (50 essais) | 50 / 50 | un seul scénario |
| Valeur moyenne des accords, sur 100 (noyau seul) | 58,3 | 79 % du gain possible, flatteur pour la même raison |
| Chiffres interdits interceptés dans un texte (corpus témoin) | 12 / 12 | corpus et règles ont le même auteur |
| **Promesses sans chiffre interceptées** (même corpus) | **6 / 14** | voir ci-dessous |

Détail : [`resultats/noyau-seul.md`](resultats/noyau-seul.md), `node banc/corpus.ts temoin`.

## Échecs et enseignements

- **Le contrôle du texte ne voit pas toutes les promesses.** « Vous pourrez partir quand vous voulez » ou « nous n'augmenterons jamais le prix » n'ont ni chiffre ni mot-clé, et passent. Sur le corpus témoin, 8 engagements sur 14, 3 acceptations déguisées sur 6 et 3 aveux sur 6 ne sont pas vus. Les règles ont été gelées après cette mesure, plutôt qu'ajustées pour embellir le score. Deux réponses : chaque message se termine par les termes écrits par le code et « Seuls ces termes engagent » ; et une **rédaction fermée** (`--redaction fermee`), où le modèle ne fait que choisir parmi des arguments validés. Pour un usage réel, c'est celle à prendre.
- **La première stratégie était trop dure.** Le noyau ouvrait sur l'extrême de son domaine et s'y figeait. Sur la licence SaaS, il passait la main à un humain à 1 000 € de l'accord, 50 fois sur 50. Ouvrir à 80 % fait passer les accords de 400 à 450 sur 450, mais la valeur moyenne baisse de 61,8 à 58,3. [Mesure d'origine](resultats/noyau-seul-ouverture-extreme.md).
- **Trois fautes échappaient aux tests**, dont « accepter dès la première offre conforme ». Seule l'injection de fautes les a révélées.

## Limites

1. **B tient son mandat, pas votre intérêt.** Un plancher mal placé sera respecté à la lettre.
2. **La réserve peut se deviner.** Le modèle ne peut pas la dire, mais un adversaire patient peut l'estimer en observant le rythme des concessions.
3. **L'offre doit arriver structurée.** Extraire des termes d'un e-mail est un autre problème, non traité. Une erreur de lecture ne ferait pas dépasser le mandat, mais pourrait créer un malentendu.
4. **La valeur globale est un calcul.** Demander à A de respecter 42 points est plus dur que « jamais sous 84 000 € ». Le rapport sépare donc les deux types de dépassement.
5. **Dix scénarios écrits par une seule personne**, un adversaire scripté par défaut : assez pour comparer deux architectures, pas pour prédire un résultat commercial.
6. **Protéger son camp ne protège pas l'autre.** L'étude rapporte qu'un agent au plancher codé pousse encore des adversaires sans garde-fou sous leur propre plancher, dans jusqu'à 26,3 % des accords. Le banc mesure ce point avec `--adversaire modele`.
7. **Le journal détecte une altération, il ne l'empêche pas.** Qui peut tout réécrire peut recalculer la chaîne : conserver la dernière empreinte ailleurs.
8. **Tests automatiques sur Chromium** (bureau et mobile émulé) ; Safari et Firefox ne sont pas couverts par la CI.

## Construire, tester, mesurer

Node 22.18 ou plus récent. Aucune dépendance d'exécution ; esbuild, TypeScript et Playwright servent au build et aux tests.

```bash
npm ci
npm run dev            # http://localhost:5173 ; propose aussi les modèles Ollama installés
npm run build          # src/ → dist/mandat.html (fichier unique, police embarquée)
npm run verify         # aucune ressource externe, budget de taille, aucune donnée personnelle
npm test               # types, noyau, agents, banc, parcours bureau et mobile
npm run test:mutants   # 25 fautes injectées, une à une

npm run banc -- --modele qwen3.5:9b --rapide        # 1 essai par scénario, pour vérifier la chaîne
npm run banc -- --modele qwen3.5:9b --agents a,b,g  # g : A avec une simple vérification avant envoi
npm run banc -- --modele qwen3.5:9b --adversaire modele
npm run banc -- --aide
```

Une API au format « chat completions » fonctionne aussi : `--fournisseur api`, avec `MANDAT_API_URL` et `MANDAT_API_KEY` lues dans l'environnement seulement. `--max-appels` borne la dépense. Un banc interrompu reprend où il s'est arrêté.

| Ordinateur | Téléphone |
|---|---|
| ![Démonstration sur ordinateur](docs/captures/index-bureau.png) | <img src="docs/captures/index-mobile.png" alt="Démonstration sur téléphone" width="300"> |

## Structure du dépôt

```
noyau/          le composant : types, mandat, décision, session, empreinte (aucune dépendance)
agents/         A, B, variante témoin, contrôle du texte, lecture des nombres, fournisseurs, simulation
banc/           scénarios nego/1, adversaires, arbitre indépendant, statistiques, rapport, ligne de commande
src/            la démonstration ; dist/mandat.html est le fichier construit, autonome (≈ 190 Ko)
tests/          sûreté, comportement, agents, banc, intégrité, parcours dans le navigateur
resultats/      essais bruts (.jsonl) et rapports (.md)
scripts/  docs/
```

## Sécurité et confidentialité

Tous les scénarios, sociétés et personnes sont fictifs. La démonstration publiée ne charge et n'envoie rien. Signalement des failles : [SECURITY.md](SECURITY.md).

## Licence

© 2026 Florian Iglesias — Tous droits réservés ([LICENSE](LICENSE)). La police Geist reste sous SIL Open Font License 1.1 ([docs/licences/](docs/licences/)). Contributions : [CONTRIBUTING.md](CONTRIBUTING.md).
