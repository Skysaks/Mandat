# Sécurité / Security policy

## Signaler une faille

Merci de **ne pas ouvrir d'issue publique** pour un problème de sécurité.

Signale-le en privé sur GitHub : **Security → Report a vulnerability** sur ce dépôt. Indique ce qui est
touché, comment le reproduire et l'impact attendu. Accusé de réception sous 7 jours ; merci de laisser un
délai raisonnable pour corriger avant toute divulgation.

*Please report vulnerabilities privately through GitHub's "Report a vulnerability" button, never in a
public issue.*

## Périmètre

Dans le périmètre : toute suite d'offres qui fait sortir du noyau une action hors mandat, toute fuite d'une
limite ou de la réserve vers le modèle ou l'appelant du service, le contournement d'une approbation, les deux pages
construites, le serveur MCP, l'API et le banc d'essai.
Limite connue et documentée, hors périmètre : une promesse sans chiffre qui passe le contrôle du texte en
rédaction libre (voir le README). Hors périmètre aussi : la plateforme d'hébergement et les failles de
dépendances déjà suivies en amont.

## Ce qui est déjà en place

- **Une seule sortie** : une décision non scellée par la session ne s'exécute pas, et ne s'exécute qu'une fois.
- **Le message adverse n'atteint jamais la décision**, et n'entre dans le prompt que comme donnée délimitée.
- **Politique de sécurité (CSP) sur la version publiée** : la page ne peut ni charger ni envoyer quoi que ce soit.
- **Aucune requête réseau à l'ouverture** : tout est embarqué dans le fichier. Le build et la CI échouent si une
  ressource externe réapparaît.
- **Aucun secret dans le code** : la clé d'API se lit dans l'environnement et n'est jamais écrite ni affichée
  (testé) ; `npm run verify` cherche jetons et adresses à chaque push.
- Dans la page, tout texte venu d'un modèle ou de l'utilisateur est inséré comme texte, jamais comme HTML.
- **Le journal contient la réserve** : il est interne et ne doit pas être transmis à l'autre partie.
- **Service** : jeton obligatoire d'au moins 24 caractères, comparé à temps constant, second jeton pour l'audit, écoute sur la
  machine seule par défaut, requêtes de 64 Ko au plus, 120 requêtes par minute et par jeton, erreurs internes jamais détaillées. Pas de
  HTTPS : à placer devant (voir `docs/INTEGRATION.md`).
- **Modèles joints par le banc d'essai** : toute redirection est refusée, la clé et les consignes ne peuvent pas partir ailleurs.
- **Clés privées, mandats et journaux** exclus par `.gitignore`.
- **Aucune dépendance d'exécution** ; quatre dépendances de développement à version exacte, contrôlées par
  `npm audit` en CI. Actions GitHub épinglées par empreinte SHA, jeton de CI en lecture seule.
