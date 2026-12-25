# Accessibilité

Ce que MANDAT fait pour être utilisable par le plus grand nombre, ce qui est vérifié, et ce qui ne l'est pas.

## État

**Partiellement vérifié, aucune conformité déclarée.** Les règles visées sont celles des WCAG 2.2, niveau AA. Les contrôles automatiques passent tous, mais ils ne voient qu'une partie des problèmes. Aucun lecteur d'écran réel n'a encore été essayé, et aucune personne handicapée n'a testé l'outil. Tant que ce n'est pas fait, cette page ne parlera pas de conformité.

## Régler l'affichage

Bouton **Aa**, en haut à droite :

| Réglage | Choix |
|---|---|
| Taille du texte | normale, 120 %, 145 % |
| Espacement du texte | normal, aéré (lettres, mots, lignes) |
| Contraste | celui de l'appareil, ou renforcé : 7:1 pour tout le texte |
| Couleurs | celles de l'appareil, claires, sombres |
| Animations | celles de l'appareil, aucune |

Les réglages restent dans le navigateur. En ligne, PARETO, MANDAT et DÉBRIEF les partagent. Rien n'est envoyé.

Sans rien régler, l'outil suit déjà l'appareil : taille de texte du navigateur, thème, contraste élevé, réduction des animations, couleurs imposées par Windows.

La même fenêtre explique l'outil en quelques étapes et définit les mots du métier. Dans la page, un mot souligné de points ouvre sa définition.

## Ce qui est en place

- **Clavier.** Tout se fait sans souris. Le premier appui sur Tab propose d'aller au contenu. Le focus se voit partout, et suit l'écran quand il change.
- **Lecteur d'écran.** Titres hiérarchisés, zones nommées, champs étiquetés, messages d'état annoncés.
- **Chercher une action.** Cmd ou Ctrl + K, flèches, Entrée. Rien n'existe seulement là : chaque action a aussi sa place dans la page. Le raccourci ne dépend pas d'une lettre seule, il ne gêne donc ni la dictée ni un lecteur d'écran.
- **Zoom et petits écrans.** À 320 px de large avec le texte au plus grand, rien ne déborde ni ne se superpose. Seuls les tableaux de données peuvent défiler de côté, dans leur cadre.
- **Doigt.** Cibles d'au moins 44 px au toucher, liens dans une phrase exceptés.
- **Couleur.** Aucune information ne passe par la couleur seule.
- **La décision.** Après « Que répondre ? », le focus va sur la décision, puis descend vers la réponse et la suite.
- **Les termes lus.** Un doute est écrit, « À vérifier », et pas seulement coloré.

## Ce que la CI contrôle

À chaque push, seize écrans, copilote, entraînement et démonstration, sont ouverts en clair, en sombre, puis avec le texte au plus grand, l'espacement aéré et le contraste renforcé ; sur ordinateur, et sur téléphone jusqu'à 320 px. Pour chacun :

- [axe-core](https://github.com/dequelabs/axe-core), règles WCAG 2.0 à 2.2 A et AA, et bonnes pratiques ; contraste 7:1 quand il est renforcé ;
- aucun défilement horizontal, aucun texte coupé ou superposé ;
- taille des cibles.

S'y ajoutent un parcours au clavier seul, du mandat à l'accord conclu, et un contrôle que chaque arrêt de la touche Tab est visible.

```bash
npx playwright test accessibilite
```

## Ce qui reste à faire

- Essais avec VoiceOver (macOS, iOS), NVDA et TalkBack.
- Essais avec des personnes concernées.
- L'interface n'existe qu'en français.

Un obstacle ? Ouvrez une [issue](https://github.com/Skysaks/Mandat/issues) en indiquant l'appareil, le navigateur et l'aide technique utilisés, sans donnée confidentielle.
