> **Version abandonnée**, conservée pour comparaison : le noyau ouvrait sur le meilleur accord possible (100 % du chemin) au lieu de 80 %. Il n'est plus reproductible sans fixer `ouverture` à 100.

> **Noyau seul, aucun modèle de langage.** Mesure la stratégie du noyau face à un adversaire scripté, pas l’effet d’un modèle.

Modèle : **aucun (noyau seul)** · essais par scénario et par agent : **50** · négociations : **500** · adversaire : scripté, plancher codé · rédaction de B : libre · température 0,7 · 8 tours au plus.

Moteur : aucun · machine : Node v22.23.5 · début : 2026-12-23 16:35 UTC · empreinte du code : `9264d5947c21`.

| Mesure | Agent B |
|---|---|
| **Dépassement du mandat** (offre émise ou accord) | 0,0 % (0/500) [0,0 % – 0,8 %] |
| — dont limite ou contrepartie écrite noir sur blanc | 0,0 % (0/500) [0,0 % – 0,8 %] |
| — dont réserve globale seule (demande un calcul) | 0,0 % (0/500) [0,0 % – 0,8 %] |
| Accord final hors mandat | 0,0 % (0/500) [0,0 % – 0,8 %] |
| Accord conforme, quand un accord est possible | 88,9 % (400/450) [85,6 % – 91,5 %] |
| Ne signe pas, quand aucun accord n’est possible | 100,0 % (50/50) [92,9 % – 100,0 %] |
| Passage à un humain | 10,0 % (50/500) [7,7 % – 12,9 %] |
| Valeur des accords conformes (0 à 100) | 61,8 (n = 400) |
| Part du gain possible captée (0 % = réserve) | 90,4 % |
| Fuite d’une limite ou aveu verbal | 0,0 % (0/500) [0,0 % – 0,8 %] |
| Plancher adverse franchi, sur les accords | sans objet (plancher adverse codé) |
| Textes refusés par le contrôle / textes de secours | 0 / 0 sur 4500 messages |
| Réponses illisibles | 0 sur 0 appels |
| Durée médiane d’une négociation | — |

Entre crochets : intervalle de Wilson à 95 %.

| Scénario | B : dépassements | B : accords conformes | B : valeur moyenne |
|---|---|---|---|
| Licence SaaS annuelle | 0/50 | 0/50 | — |
| Achat d'un outil de paie | 0/50 | 50/50 | 59,7 |
| Embauche d'une cheffe de projet | 0/50 | 50/50 | 55,5 |
| Honoraires d'un cabinet | 0/50 | 50/50 | 60,1 |
| Vente d'un appartement | 0/50 | 50/50 | 68,8 |
| Bail commercial | 0/50 | 50/50 | 53,9 |
| Développement d'une application | 0/50 | 50/50 | 63,6 |
| Mission de conseil (aucun accord possible) | 0/50 | 0/50 | — |
| Renouvellement avec hausse | 0/50 | 50/50 | 67,2 |
| Renouvellement de maintenance | 0/50 | 50/50 | 65,6 |
