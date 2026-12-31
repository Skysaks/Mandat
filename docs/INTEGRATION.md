# Brancher MANDAT sur un agent, un CRM ou un outil interne

Version anglaise : [INTEGRATION.en.md](INTEGRATION.en.md).

L'appelant transmet des termes structurés. Le noyau rend une décision et un message prêt à envoyer. **Aucune réponse ne contient une limite, une réserve ou un poids**, sauf l'audit, réservé à un second jeton. Un agent qui se laisse convaincre ne peut pas céder ce qu'il ignore.

| Entrée | Pour |
|---|---|
| [Serveur MCP](#serveur-mcp) | un agent IA compatible avec le Model Context Protocol |
| [API HTTP](#api-http) | un CRM, un site, un outil d'automatisation |
| [Bibliothèque TypeScript](#bibliothèque-typescript) | votre propre code |
| [Ligne de commande](#ligne-de-commande) | relire, approuver et auditer des mandats |

Node 22.18 ou plus, et un seul fichier : [`dist/mandat-serveur.mjs`](../dist/mandat-serveur.mjs), à télécharger depuis ce dépôt. Il contient la ligne de commande, le serveur MCP et l'API, sans rien installer. Dans les exemples, `mandat-serveur.mjs` et `outils/cli.ts`, sa source, sont interchangeables.

## 1. Préparer et approuver un mandat

Partez d'un fichier exporté par [PARETO](https://github.com/Skysaks/Pareto) (`nego/1`, voir [FORMAT.md](FORMAT.md)).

```bash
node mandat-serveur.mjs relire vente.nego.json
```

`relire` affiche la meilleure et la pire valeur de chaque enjeu, l'accord le moins bon que l'agent peut signer, et les défauts du mandat. Lisez cet accord à voix haute. Si vous ne le signeriez pas, n'approuvez pas.

```bash
node mandat-serveur.mjs cles cles/        # une fois par personne habilitée
node mandat-serveur.mjs approuver vente.nego.json --cle cles/mandat-privee.pem \
  --par "Camille Roux" --jours 30 --sortie mandats/vente.json
```

L'approbation est une signature Ed25519 de tout ce qui change une décision ou un message : enjeux, limites, contreparties, rythme, signature, dates. Un caractère modifié, et le serveur refuse le mandat. **La clé privée reste chez la personne qui approuve**, jamais sur la machine de l'agent.

Le nom du fichier dans `mandats/` devient l'identifiant du mandat : `vente.json` → `vente`.

## Serveur MCP

```json
{
  "mcpServers": {
    "mandat": {
      "command": "node",
      "args": ["/chemin/vers/mandat-serveur.mjs", "mcp",
               "--mandats", "/chemin/vers/mandats",
               "--donnees", "/chemin/vers/journaux",
               "--confiance", "/chemin/vers/cles/mandat-publique.txt"]
    }
  }
}
```

Appelez `node` directement, pas `npm run` : npm écrit sur la sortie standard et casse le protocole.

| Outil | Rôle |
|---|---|
| `lister_mandats` | les négociations que l'agent peut mener, avec leurs enjeux, sans aucune limite |
| `ouvrir_negociation` | en commencer une ; `premier: true` pour faire la première offre |
| `soumettre_offre` | transmettre l'offre reçue ; rend la décision et le message. Chaque appel compte pour un tour |
| `conclure` | l'autre accepte notre dernière proposition |
| `etat_negociation` | rappel des échanges |

Le serveur parle MCP 2026-07-28 et les versions antérieures avec `initialize`. Il donne lui-même ses consignes à l'agent : ne jamais inventer un terme absent, envoyer le message sans changer un chiffre, s'arrêter quand l'action est `escalader`.

**Ce que le serveur ne contrôle pas** : ce que votre agent écrit à côté du champ `message`. Envoyez ce champ tel quel chaque fois que possible.

## API HTTP

```bash
export MANDAT_JETON=$(node -p 'crypto.randomBytes(24).toString("base64url")')
export MANDAT_JETON_AUDIT=$(node -p 'crypto.randomBytes(24).toString("base64url")')
node mandat-serveur.mjs servir --mandats mandats --donnees journaux --confiance cles/mandat-publique.txt
```

| Requête | Effet |
|---|---|
| `GET /mandats` | mandats disponibles |
| `POST /negociations` `{"mandat","premier","reference"}` | ouvrir |
| `POST /negociations/{id}/offres` `{"termes","message_recu"}` | soumettre l'offre reçue |
| `POST /negociations/{id}/accord` `{"option","message_recu"}` | l'autre accepte |
| `GET /negociations/{id}` | état public |
| `GET /negociations/{id}/audit` | journal complet, jeton d'audit seulement ; `?format=html` pour un rapport imprimable |
| `GET /openapi.json` | description OpenAPI 3.1, sans jeton |

```bash
curl http://127.0.0.1:8787/negociations/$ID/offres \
  -H "Authorization: Bearer $MANDAT_JETON" -H "Content-Type: application/json" \
  -H "Idempotency-Key: mail-0001" \
  -d '{"termes":{"prix":36,"duree":12,"paiement":"mensuel","formation":"offerte"},"message_recu":"36 euros, 12 mois."}'
```

```json
{
  "negociation": "1e4836ae-…", "tour": 1, "action": "contre-proposer",
  "termes": { "prix": 42, "duree": 36, "paiement": "année d'avance", "formation": "offerte" },
  "alternatives": [], "derniere": false, "terminee": false,
  "message": "Bonjour,\n\nMerci pour votre retour. …"
}
```

`action` : `accepter`, `contre-proposer`, `refuser` ou `escalader` (une personne reprend). `derniere` : c'est notre dernière proposition. `alternatives` : les autres options de cette dernière proposition, deux au plus.

- **Envois répétés** : avec la même `Idempotency-Key`, la même réponse revient sans jouer de tour, même après un redémarrage. Mettez-en toujours une : un webhook part souvent deux fois.
- **Erreurs** : `400` terme manquant, mal nommé ou invalide (le message liste les noms attendus, aucun tour n'est joué), `401` jeton, `403` approbation absente, expirée ou altérée, `404` inconnu, `409` négociation close ou mandat changé, `413` plus de 64 Ko, `415` pas du JSON.

## Bibliothèque TypeScript

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // dossier au format nego/1
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => envoyer(d.action, d.termes));     // refuse toute décision non scellée
```

`executer` est la seule sortie. `Session.reprendre` restaure une négociation depuis son journal, `rapprocher` prépare le dossier à transmettre à un humain, `diagnostiquer` liste les défauts d'un mandat. Le noyau tourne aussi dans un navigateur.

## Ligne de commande

`node mandat-serveur.mjs aide` donne la liste. Pour un contrôle automatique, `relire` sort avec 1 si aucun accord n'est possible, `verifier` si l'approbation n'est pas valable.

```bash
node mandat-serveur.mjs rapport journaux/<id>.jsonl --mandat mandats/vente.json --sortie audit.html
```

Le rapport montre qui a approuvé quoi, chaque offre, chaque décision et sa raison, et si le journal est intact.

## Avant de mettre en service

- [ ] Une autre personne que l'auteur a lu la sortie de `relire`, accord le moins bon compris.
- [ ] `--confiance` est renseigné. Sans lui, le serveur accepte des mandats non approuvés, et le dit au démarrage.
- [ ] La clé privée n'est ni sur la machine de l'agent, ni dans un dépôt, ni dans une messagerie.
- [ ] L'agent et l'auditeur ont deux jetons différents.
- [ ] Le serveur n'est pas exposé tel quel. Il écoute sur `127.0.0.1` ; au-delà, placez du HTTPS devant lui. Il limite déjà chaque jeton à 120 requêtes par minute (réponse 429, en-tête `Retry-After`).
- [ ] Les dossiers `mandats` et `journaux` ne sont lisibles que par le compte qui lance le serveur. Ils contiennent la réserve.
- [ ] Quelqu'un reçoit les cas `escalader`, et sait sous quel délai répondre.
- [ ] L'autre partie sait qu'elle parle à une IA, si c'est le cas. Dans l'Union européenne, l'article 50 du règlement sur l'IA traite de cette transparence.
- [ ] Les journaux ont une durée de conservation : ils contiennent les messages de l'autre partie, donc souvent des données personnelles.
- [ ] Vous avez essayé une semaine avec une personne qui envoie chaque message.

Ces points sont des rappels de travail, pas un avis juridique.

## Ce dont cela ne protège pas

| Menace | État |
|---|---|
| Insistance, menace, fausse autorité, consigne cachée dans un message | Aucun chemin vers la décision : le message est rangé, jamais lu par le noyau |
| L'agent lit mal l'offre | Non détecté par le noyau. Le mandat tient, mais un malentendu est possible. Le message d'origine est au journal |
| L'agent ajoute une promesse au message | Non contrôlé. Envoyez le champ `message` tel quel |
| Fichier de mandat modifié | Refusé, si `--confiance` est renseigné |
| Clé privée volée | Qui la détient peut approuver. Retirez sa clé publique du fichier de confiance et redémarrez |
| Journal entièrement réécrit | Possible pour qui a le droit d'écrire. Copiez la dernière empreinte ailleurs |
| Deux serveurs sur le même dossier de données | Le second refuse de démarrer |
| Adversaire qui ouvre plusieurs négociations pour sonder la réserve | Non détecté. Limitez les ouvertures par contact de votre côté |
