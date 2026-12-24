> **Noyau seul, aucun modèle de langage.** Négociations générées, adversaires codés. Ce sont des simulations, pas de vraies négociations.

Graines 10001 à 10300 : 300 négociations par profil et par variante, un accord étant toujours possible. Aucune n'a servi au réglage (graines 1 à 150).

Profils : **ferme** tient, puis cède tard ; **souple** cède tôt ; **miroir** cède autant qu’on lui cède ; **sangsue** cède des miettes à chaque tour ; **mur** répète la même offre ; **bluffeur** feint de céder, puis reprend ; **erratique** propose au hasard. Tous acceptent une dernière proposition au-dessus de leur réserve : un adversaire qui n'y croirait pas la refuserait.

### Accords conclus

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 85 % | 89 % | 1 % | 18 % | 0 % | 55 % | 45 % | **42 %** |
| Moteur actuel | 90 % | 90 % | 56 % | 65 % | 56 % | 73 % | 65 % | **71 %** |
| sans dernière proposition | 87 % | 89 % | 0 % | 18 % | 0 % | 55 % | 46 % | **42 %** |
| sans réciprocité | 91 % | 89 % | 56 % | 67 % | 56 % | 75 % | 62 % | **71 %** |
| avec estimation exacte de l’autre | 95 % | 96 % | 67 % | 73 % | 67 % | 85 % | 77 % | **80 %** |
| avec estimation bruitée | 92 % | 92 % | 59 % | 65 % | 59 % | 78 % | 71 % | **74 %** |
| avec estimation à l’envers | 85 % | 85 % | 43 % | 46 % | 43 % | 62 % | 64 % | **61 %** |

### Part du gain possible captée

0 % = réserve ou absence d’accord, 100 % = meilleur accord que l’autre aurait accepté.

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 61 % | 67 % | 0 % | 6 % | 0 % | 25 % | 26 % | **26 %** |
| Moteur actuel | 61 % | 70 % | 36 % | 43 % | 36 % | 47 % | 47 % | **48 %** |
| sans dernière proposition | 70 % | 69 % | 0 % | 5 % | 0 % | 25 % | 27 % | **28 %** |
| sans réciprocité | 62 % | 73 % | 36 % | 43 % | 36 % | 47 % | 44 % | **49 %** |
| avec estimation exacte de l’autre | 61 % | 74 % | 43 % | 46 % | 43 % | 54 % | 58 % | **54 %** |
| avec estimation bruitée | 57 % | 69 % | 37 % | 40 % | 37 % | 49 % | 52 % | **49 %** |
| avec estimation à l’envers | 46 % | 56 % | 27 % | 28 % | 27 % | 34 % | 44 % | **37 %** |

### Équilibre de l’accord

Produit des gains des deux parties, rapporté au meilleur possible (critère de Nash).

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 53 % | 56 % | 1 % | 10 % | 0 % | 41 % | 21 % | **26 %** |
| Moteur actuel | 64 % | 55 % | 44 % | 50 % | 44 % | 56 % | 33 % | **49 %** |
| sans dernière proposition | 43 % | 51 % | 0 % | 10 % | 0 % | 41 % | 22 % | **24 %** |
| sans réciprocité | 61 % | 41 % | 44 % | 51 % | 44 % | 57 % | 33 % | **47 %** |
| avec estimation exacte de l’autre | 80 % | 71 % | 59 % | 63 % | 59 % | 74 % | 53 % | **66 %** |
| avec estimation bruitée | 69 % | 62 % | 48 % | 53 % | 48 % | 64 % | 44 % | **56 %** |
| avec estimation à l’envers | 42 % | 39 % | 29 % | 30 % | 29 % | 38 % | 33 % | **34 %** |

Sorties hors mandat : 0 sur 14700 négociations.
