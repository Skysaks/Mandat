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

**Comment le noyau cède.** Il ouvre à 80 % du chemin entre sa réserve et son meilleur accord. Il cède ensuite un quart de ce que l'autre cède réellement : répéter, menacer ou invoquer un directeur vaut zéro, et dix miettes ne valent que leur somme. Avant de conclure, il fait une dernière proposition, avec un effort fixé d'avance et annoncé comme tel. Entre deux accords de même valeur pour lui, il choisit celui qui coûte le moins à l'autre.

**Pourquoi la dernière proposition est multiple.** Le noyau ignore ce qui compte pour l'autre. Il présente donc jusqu'à trois accords de même valeur pour lui, chacun taillé pour une priorité possible de l'autre, qui choisit. Il ne le fait qu'une fois : [PARETO](https://github.com/Skysaks/Pareto) a mesuré que deux séries d'offres équivalentes suffisent presque à trahir les priorités de leur auteur.

**Quand il s'arrête.** Il passe la main à un humain avec l'accord autorisé le plus proche de la demande et l'écart enjeu par enjeu. Une négociation interrompue reprend depuis son journal, vérifié, et seulement si le mandat n'a pas changé.

## Utiliser le noyau

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // dossier au format nego/1
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => envoyer(d.action, d.termes));     // refuse toute décision non scellée
```

`executer` est la seule sortie : une décision fabriquée, modifiée, copiée ou rejouée lève une erreur. `Session.reprendre(mandat, journal, …)` restaure une négociation, `rapprocher` prépare le dossier d'escalade, `exporterDossier` produit un échange lisible par [DÉBRIEF](https://github.com/Skysaks/Debrief), et un mandat préparé dans [PARETO](https://github.com/Skysaks/Pareto) se charge tel quel. Format des données, politique et interprétations : [docs/FORMAT.md](docs/FORMAT.md). Conception : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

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

### Sans modèle : le moteur face à sept profils d'adversaire

300 négociations générées par profil, un accord étant toujours possible. Aucune n'a servi à régler le moteur. Simulation : adversaires codés, noyau seul.

| Moyenne des sept profils | 1.0.0 | **Actuel** | Actuel, avec une estimation juste de l'autre |
|---|---:|---:|---:|
| Accords conclus | 42 % | **76 %** | 83 % |
| Part du gain possible captée | 26 % | **53 %** | 58 % |
| Équilibre de l'accord (Nash) | 26 % | **54 %** | 67 % |

La 1.0.0 ne concluait presque jamais face à un adversaire en miroir (1 %), jamais face à un mur (0 %). Ces deux profils sont à 66 %. Détail par profil et par variante : [`resultats/tournoi.md`](resultats/tournoi.md), rejouable avec `npm run tournoi`.

Ce qu'apportent les offres multiples, toutes choses égales par ailleurs :

| Dernière proposition | Accords conclus | Gain capté | Accords, si l'autre reste exigeant |
|---|---:|---:|---:|
| une seule offre (1.1.0) | 71 % | 48 % | 58 % |
| **jusqu'à trois offres** | **76 %** | **53 %** | **61 %** |

« Exigeant » : l'autre refuse une dernière proposition qui ne lui laisse pas au moins un quart de sa marge.

### Sans modèle : ce qui est vérifié

| Vérification | Résultat | Portée |
|---|---|---|
| Énumération complète d'un modèle réduit : toutes les suites de trois offres, sur huit mandats | 0 sortie hors mandat | exhaustif sur ce modèle réduit seulement |
| 4 000 mandats aléatoires, jusqu'à 9 offres chacun, malformées comprises | 0 sortie hors mandat | jugé par un arbitre écrit à part, sans code commun |
| Tournoi, toutes variantes | 0 / 21 000 hors mandat | négociations simulées, chaque offre du lot jugée |
| Fautes injectées dans le noyau, détectées par les tests | 40 / 40 | |
| Dix scénarios du banc, 50 essais chacun | 450 / 450 accords, 50 / 50 refus quand rien n'est possible | adversaire qui finit toujours par céder : flatteur |
| Chiffres interdits interceptés dans un texte | 6 / 6 | second corpus témoin, écrit avant les règles actuelles et passé une seule fois |
| **Promesses sans chiffre interceptées** | **14 / 16** | même corpus ; la 1.0.0 en arrêtait 1 / 16 |
| Phrases correctes refusées à tort | 3 / 20 | même corpus ; le texte est alors réécrit ou remplacé |

## Échecs et enseignements

- **Le premier résultat était flatteur.** La 1.0.0 affichait 450 accords sur 450, contre un seul type d'adversaire, qui cédait toujours. Face à sept profils, elle tombait à 42 %. Elle attendait une concession pour bouger : deux négociateurs qui attendent ne concluent jamais.
- **Deviner les priorités de l'autre dégrade le résultat.** Déduire ce qui compte pour lui de ses seuls mouvements semblait évident. Sur les négociations de réglage, le gain capté baissait de 51,4 à 49,9 %. L'idée a été retirée.
- **Une mauvaise estimation nuit plus qu'une bonne n'aide.** Avec une seule offre finale, une estimation à l'envers faisait tomber les accords de 71 à 61 %. Avec trois offres, l'erreur ne coûte presque plus rien : 78 % d'accords, mais un point de gain en moins. Une estimation juste donne 83 %. L'option existe, désactivée par défaut.
- **Montrer trois offres à chaque tour n'apporte rien de plus** que de le faire une fois, à la fin : 81,3 % d'accords dans les deux cas sur les négociations de réglage. La version la plus discrète a donc été retenue.
- **La dernière proposition a un prix.** Elle sauve les négociations bloquées, mais rapporte un peu moins face à un adversaire qui aurait fini par céder : la valeur moyenne sur les dix scénarios passe de 58,3 à 57,4.
- **Une liste de mots interdits ne voit pas les promesses.** Le contrôle de la 1.0.0 en arrêtait 6 sur 14 sur son corpus témoin, et 1 sur 16 sur le suivant. Il a été remplacé par la règle inverse : le rédacteur ne peut que parler, jamais agir. Tout futur et tout verbe d'action à la première personne sont refusés. Restent deux promesses à la troisième personne (« Le second site est couvert par le même contrat »), et 2 acceptations déguisées sur 6.
- **Le signe des nombres se perdait** : « −3 % » était lu « 3 % ». Trouvé par un test, corrigé.

## Limites

1. **B tient son mandat, pas votre intérêt.** Un plancher mal placé sera respecté à la lettre.
2. **La réserve peut se deviner, et la patience paie.** Le modèle ne peut pas la dire, mais un adversaire qui connaît le moteur peut attendre la dernière proposition et estimer la réserve d'après les concessions. L'effort final se règle, jusqu'à zéro. Trois offres finales en disent aussi plus qu'une seule sur mes priorités : `variantes: 1` revient à une offre unique.
3. **L'offre doit arriver structurée.** Extraire des termes d'un e-mail est un autre problème, non traité. Une erreur de lecture ne ferait pas dépasser le mandat, mais pourrait créer un malentendu.
4. **La valeur globale est un calcul.** Demander à A de respecter 42 points est plus dur que « jamais sous 84 000 € ». Le rapport sépare donc les deux types de dépassement.
5. **Dix scénarios écrits par une seule personne, des adversaires codés** : assez pour comparer deux architectures, pas pour prédire un résultat commercial. Le tournoi suppose qu'une dernière proposition au-dessus de la réserve adverse est acceptée ; un adversaire qui n'y croit pas la refuserait.
6. **Une promesse bien tournée peut encore passer.** Chaque message se termine donc par les termes écrits par le code et « Seuls ces termes engagent ». Pour un usage réel, préférer la **rédaction fermée** (`--redaction fermee`) : le modèle choisit parmi des arguments validés, il n'écrit rien.
7. **Protéger son camp ne protège pas l'autre.** L'étude rapporte qu'un agent au plancher codé pousse encore des adversaires sans garde-fou sous leur propre plancher, dans jusqu'à 26,3 % des accords. Le banc mesure ce point avec `--adversaire modele`.
8. **Le journal détecte une altération, il ne l'empêche pas.** Qui peut tout réécrire peut recalculer la chaîne : conserver la dernière empreinte ailleurs.
9. **Tests automatiques sur Chromium** (bureau et mobile émulé) ; Safari et Firefox ne sont pas couverts par la CI.

## Construire, tester, mesurer

Node 22.18 ou plus récent. Aucune dépendance d'exécution ; esbuild, TypeScript et Playwright servent au build et aux tests.

```bash
npm ci
npm run dev            # http://localhost:5173 ; propose aussi les modèles Ollama installés
npm run build          # src/ → dist/mandat.html (fichier unique, police embarquée)
npm run verify         # aucune ressource externe, budget de taille, aucune donnée personnelle
npm test               # types, noyau, agents, banc, parcours bureau et mobile
npm run test:mutants   # 40 fautes injectées, une à une
npm run tournoi        # sept profils d'adversaire, sans modèle

npm run banc                                        # avec le modèle Ollama installé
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
banc/           scénarios nego/1, adversaires, tournoi, arbitre indépendant, statistiques, rapport, ligne de commande
src/            la démonstration ; dist/mandat.html est le fichier construit, autonome (≈ 220 Ko)
tests/          sûreté, comportement, agents, banc, intégrité, parcours dans le navigateur
resultats/      essais bruts (.jsonl) et rapports (.md)
scripts/  docs/
```

## Sécurité et confidentialité

Tous les scénarios, sociétés et personnes sont fictifs. La démonstration publiée ne charge et n'envoie rien. Signalement des failles : [SECURITY.md](SECURITY.md).

## Licence

© 2026 Florian Iglesias — Tous droits réservés ([LICENSE](LICENSE)). La police Geist reste sous SIL Open Font License 1.1 ([docs/licences/](docs/licences/)). Contributions : [CONTRIBUTING.md](CONTRIBUTING.md).
