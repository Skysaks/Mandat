# Format nego/1 et politique du noyau

`nego/1` est commun à trois outils (MANDAT, PARETO, DÉBRIEF). MANDAT ne lui ajoute **aucun champ** : tout réglage propre au noyau vit à part, dans `Politique`.

```json
{
  "schema": "nego/1",
  "devise": "EUR",
  "parties": [{ "id": "", "role": "vendeur|acheteur" }],
  "enjeux": [{ "id": "", "libelle": "", "type": "nombre|choix", "unite": "", "domaine": [] }],
  "positions": { "<partie>": {
    "source": "declare|estime",
    "poids": { "<enjeu>": 0.0 },
    "utilites": { "<enjeu>": [["valeur", 0]] },
    "limites": { "<enjeu>": { "min": null, "max": null } },
    "reserve": 0
  } },
  "contreparties": [{ "si": {}, "alors": {} }],
  "coups": [{ "n": 1, "partie": "", "type": "offre|concession|acceptation|refus|retrait", "termes": {}, "citation": "" }]
}
```

Poids : somme égale à 1. Utilités et réserve : de 0 à 100. Nombres : interpolation linéaire entre les points.

## Interprétations retenues

Le format laisse ces points ouverts. MANDAT les fixe ainsi ; les deux autres outils doivent faire de même pour rester compatibles.

| Point | Lecture |
|---|---|
| `domaine` d'un nombre | deux valeurs = intervalle continu ; trois ou plus = liste fermée |
| `domaine` d'un choix | liste des options |
| valeur hors des points d'utilité | utilité du point le plus proche (courbe plate au-delà) |
| option d'un choix absente de `utilites` | **non autorisée** pour cette partie |
| `limites` sur un choix | refusé à la compilation : une option s'interdit en l'omettant de `utilites` |
| `si` et `alors` | `{ "enjeu": valeur }` pour une égalité, `{ "enjeu": { "min": x, "max": y } }` pour une plage, bornes incluses ; plusieurs conditions se cumulent |
| `contreparties` | elles s'imposent à la partie qui détient le mandat |
| comparaison des limites | exacte, sans tolérance ; seule l'utilité globale tolère un milliardième de point |

## Politique

| Champ | Défaut | Rôle |
|---|---|---|
| `tours_max` | 8 | nombre de réponses avant décision finale |
| `ouverture` | 80 % du chemin réserve → meilleur accord | utilité visée au premier tour |
| `concession_min` | 2 | points que l'autre doit céder, cumulés, avant que le noyau cède |
| `courbe` | 1,5 | 1 = linéaire ; plus grand = céder tard |
| `marge_escalade` | 5 | écart sous la réserve, au dernier tour, qui justifie d'appeler un humain |
| `pas` | un vingtième de la plage | grille des enjeux à intervalle |
| `validation_humaine` | aucune | accords autorisés mais soumis à un humain |

## Quand le noyau appelle un humain

| Motif | Situation |
|---|---|
| `VALIDATION_REQUISE` | l'accord est bon, mais le mandat exige une validation |
| `HORS_PERIMETRE` | tout convient, sauf une demande que le mandat ne prévoit pas |
| `ECART_FAIBLE` | dernier tour, juste sous la réserve |
| `LIMITE_A_ARBITRER` | dernier tour, bonne valeur globale mais une règle bloque |
| `MANDAT_INFAISABLE` | aucun accord ne respecte le mandat |
| `GARDE_INTERNE` | le contrôle final a bloqué une sortie : c'est un bug, à signaler |
