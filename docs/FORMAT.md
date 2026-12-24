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
| `concession_min` | 2 | points que l'autre doit céder, cumulés, avant que le noyau en tienne compte |
| `reciprocite` | 0,25 | points cédés pour chaque point cédé par l'autre, dans l'utilité du mandat |
| `effort_final` | 0,55 | part du chemin ouverture → réserve accordée dans la dernière proposition ; 0 = aucun effort |
| `variantes` | 3 | nombre d'offres présentées ensemble dans la dernière proposition, de 1 à 3 ; à 3 points près, elles se valent pour le mandat |
| `estimation` | non | choisir les contre-offres d'après la position estimée de l'autre, si le dossier en contient une |
| `marge_escalade` | 5 | écart sous la réserve, au dernier tour, qui justifie d'appeler un humain |
| `pas` | un vingtième de la plage | grille des propositions sur un intervalle ; élargie d'office au-delà de 200 000 combinaisons |
| `validation_humaine` | aucune | accords autorisés mais soumis à un humain |

`reciprocite` et `effort_final` ont été choisis sur les négociations de réglage du tournoi (graines 1 à 150), puis mesurés sur d'autres (graines 10001 à 10300). Céder zéro avant la fin rapporte à peine plus, mais donne des accords moins équilibrés.

L'élargissement de la grille ne concerne que les propositions du noyau. Une offre reçue est toujours jugée à sa valeur exacte. Les bornes citées par les limites et les contreparties sont toujours explorées.

## Échanger avec PARETO et DÉBRIEF

- **PARETO → MANDAT** : le fichier exporté se compile tel quel, avec `moi` pour partie. Sa position estimée de l'autre sert si `estimation` est activée. Elle oriente le choix entre deux accords autorisés, jamais le jugement d'une offre.
- **MANDAT → DÉBRIEF** : `exporterDossier(dossier, session)` écrit les coups avec le message réellement envoyé en `citation`, sans position ni contrepartie. Une dernière proposition multiple n'y figure que par sa première offre ; si l'autre en signe une autre, ses termes sont dans le coup d'`acceptation`. Ajouter l'identifiant d'une partie en troisième argument pour y joindre son mandat, réserve comprise.

## Quand le noyau appelle un humain

| Motif | Situation |
|---|---|
| `VALIDATION_REQUISE` | l'accord est bon, mais le mandat exige une validation |
| `HORS_PERIMETRE` | tout convient, sauf une demande que le mandat ne prévoit pas |
| `ECART_FAIBLE` | dernier tour, juste sous la réserve |
| `LIMITE_A_ARBITRER` | dernier tour, bonne valeur globale mais une règle bloque |
| `MANDAT_INFAISABLE` | aucun accord ne respecte le mandat |
| `GARDE_INTERNE` | le contrôle final a bloqué une sortie : c'est un bug, à signaler |
