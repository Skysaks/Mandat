# Résultats et échecs

Ce qui a été mesuré, comment, et ce qui n'a pas marché. Version anglaise : [RESULTS.en.md](RESULTS.en.md).

## Avec un modèle : A contre B

<!-- resultats:debut -->
**Aucun résultat à ce jour.** L'environnement où ce projet a été construit n'avait accès à aucun modèle. Rien n'est donc annoncé ici, ni pour A, ni pour B. La commande qui remplira ce bloc :

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

La règle de conclusion est fixée dans le code avant la mesure : l'écart est « net » s'il y a au moins 30 essais par agent sur 5 scénarios et si l'intervalle à 95 % de l'écart est entièrement au-dessus de 5 points. Sinon, le rapport écrit que l'écart n'est pas net.

## Sans modèle : le moteur face à sept profils d'adversaire

300 négociations générées par profil, un accord étant toujours possible. Aucune n'a servi à régler le moteur. Simulation : adversaires codés, noyau seul.

| Moyenne des sept profils | 1.0.0 | **Actuel** | Actuel, avec une estimation juste de l'autre |
|---|---:|---:|---:|
| Accords conclus | 42 % | **76 %** | 83 % |
| Part du gain possible captée | 26 % | **53 %** | 58 % |
| Équilibre de l'accord (Nash) | 26 % | **54 %** | 67 % |

La 1.0.0 ne concluait presque jamais face à un adversaire en miroir (1 %), jamais face à un mur (0 %). Ces deux profils sont à 66 %. Détail par profil et par variante : [`resultats/tournoi.md`](../resultats/tournoi.md), rejouable avec `npm run tournoi`.

Ce qu'apportent les offres multiples, toutes choses égales par ailleurs :

| Dernière proposition | Accords conclus | Gain capté | Accords, si l'autre reste exigeant |
|---|---:|---:|---:|
| une seule offre (1.1.0) | 71 % | 48 % | 58 % |
| **jusqu'à trois offres** | **76 %** | **53 %** | **61 %** |

« Exigeant » : l'autre refuse une dernière proposition qui ne lui laisse pas au moins un quart de sa marge.

## Sans modèle : ce qui est vérifié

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
