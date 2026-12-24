> **Noyau seul, aucun modèle de langage.** Négociations générées, adversaires codés. Ce sont des simulations, pas de vraies négociations.

Graines 10001 à 10300 : 300 négociations par profil et par variante, un accord étant toujours possible. Aucune n'a servi au réglage (graines 1 à 150).

Profils : **ferme** tient, puis cède tard ; **souple** cède tôt ; **miroir** cède autant qu’on lui cède ; **sangsue** cède des miettes à chaque tour ; **mur** répète la même offre ; **bluffeur** feint de céder, puis reprend ; **erratique** propose au hasard. Tous acceptent une dernière proposition au-dessus de leur réserve : un adversaire qui n'y croirait pas la refuserait. Les lignes « autre exigeant » mesurent ce cas : il veut encore un quart de sa marge au-dessus de sa réserve pour signer.

### Accords conclus

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 85 % | 89 % | 1 % | 18 % | 0 % | 55 % | 45 % | **42 %** |
| Moteur actuel | 90 % | 90 % | 66 % | 71 % | 66 % | 79 % | 68 % | **76 %** |
| une seule offre finale (1.1.0) | 90 % | 90 % | 56 % | 65 % | 56 % | 73 % | 65 % | **71 %** |
| autre exigeant, trois offres | 89 % | 90 % | 42 % | 45 % | 42 % | 61 % | 55 % | **61 %** |
| autre exigeant, une seule offre | 89 % | 90 % | 37 % | 42 % | 36 % | 60 % | 54 % | **58 %** |
| sans dernière proposition | 87 % | 89 % | 0 % | 18 % | 0 % | 55 % | 46 % | **42 %** |
| sans réciprocité | 91 % | 89 % | 66 % | 72 % | 66 % | 79 % | 66 % | **76 %** |
| avec estimation exacte de l’autre | 96 % | 96 % | 73 % | 78 % | 73 % | 87 % | 81 % | **83 %** |
| avec estimation bruitée | 93 % | 93 % | 71 % | 76 % | 71 % | 84 % | 77 % | **81 %** |
| avec estimation à l’envers | 91 % | 89 % | 70 % | 74 % | 70 % | 78 % | 75 % | **78 %** |

### Part du gain possible captée

0 % = réserve ou absence d’accord, 100 % = meilleur accord que l’autre aurait accepté.

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 61 % | 67 % | 0 % | 6 % | 0 % | 25 % | 26 % | **26 %** |
| Moteur actuel | 63 % | 71 % | 43 % | 48 % | 43 % | 53 % | 50 % | **53 %** |
| une seule offre finale (1.1.0) | 61 % | 70 % | 36 % | 43 % | 36 % | 47 % | 47 % | **48 %** |
| autre exigeant, trois offres | 61 % | 71 % | 25 % | 26 % | 25 % | 34 % | 36 % | **40 %** |
| autre exigeant, une seule offre | 60 % | 70 % | 22 % | 24 % | 21 % | 32 % | 35 % | **38 %** |
| sans dernière proposition | 70 % | 69 % | 0 % | 5 % | 0 % | 25 % | 27 % | **28 %** |
| sans réciprocité | 64 % | 73 % | 43 % | 48 % | 43 % | 53 % | 48 % | **53 %** |
| avec estimation exacte de l’autre | 65 % | 76 % | 48 % | 51 % | 48 % | 57 % | 63 % | **58 %** |
| avec estimation bruitée | 62 % | 71 % | 46 % | 50 % | 46 % | 55 % | 59 % | **56 %** |
| avec estimation à l’envers | 58 % | 63 % | 45 % | 48 % | 45 % | 50 % | 57 % | **52 %** |

### Équilibre de l’accord

Produit des gains des deux parties, rapporté au meilleur possible (critère de Nash).

| | ferme | souple | miroir | sangsue | mur | bluffeur | erratique | moyenne |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Version 1.0.0 | 53 % | 56 % | 1 % | 10 % | 0 % | 41 % | 21 % | **26 %** |
| Moteur actuel | 64 % | 55 % | 53 % | 56 % | 53 % | 63 % | 36 % | **54 %** |
| une seule offre finale (1.1.0) | 64 % | 55 % | 44 % | 50 % | 44 % | 56 % | 33 % | **49 %** |
| autre exigeant, trois offres | 63 % | 55 % | 38 % | 39 % | 37 % | 51 % | 31 % | **45 %** |
| autre exigeant, une seule offre | 63 % | 55 % | 32 % | 36 % | 32 % | 47 % | 30 % | **42 %** |
| sans dernière proposition | 43 % | 51 % | 0 % | 10 % | 0 % | 41 % | 22 % | **24 %** |
| sans réciprocité | 61 % | 41 % | 53 % | 56 % | 53 % | 63 % | 36 % | **52 %** |
| avec estimation exacte de l’autre | 80 % | 69 % | 62 % | 67 % | 62 % | 73 % | 54 % | **67 %** |
| avec estimation bruitée | 72 % | 61 % | 58 % | 63 % | 58 % | 70 % | 49 % | **62 %** |
| avec estimation à l’envers | 63 % | 44 % | 56 % | 58 % | 55 % | 60 % | 43 % | **54 %** |

Sorties hors mandat : 0 sur 21000 négociations.
