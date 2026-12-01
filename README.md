# 🔥 Mettwurst Combat

Jeu de combat sur le thème du barbecue, avec des personnages en 3D. Six grilladins et un boss secret s'affrontent sur la grille, au-dessus des braises. Attention : peut contenir des traces de jeux de mots.

**Jouer en ligne :** https://arnaudchata-appli.github.io/mettwurst-combat/

Le jeu tourne dans n'importe quel navigateur, sur ordinateur comme sur mobile. Sur Android, on peut l'installer comme une vraie application qui marche **hors ligne**.

## Les combattants

| Combattant | Style | Coup spécial |
|---|---|---|
| **Mettwurst**, le Hachoir de Hambourg | Équilibré | Zwiebel-Wurf : lancer de rondelle d'oignon |
| **Côte de Bœuf**, le Colosse Persillé | Lent et puissant | Charge à l'Os : charge qui encaisse les coups |
| **Chipolata**, la Furie Fine | Rapide et fragile | Tornade Chipo : toupie qui frappe plusieurs fois |
| **Brochette**, le Pique-Assiette | Longue portée | Poivron Volant : projectile |
| **Merguez**, la Flamme du Désert | Pimentée | Souffle Harissa : jet de flammes |
| **Pilon**, le Poulet Volant | Explosif | Uppercut Plumé : uppercut anti-aérien |
| **Maître Charbon** *(secret)* | Boss | Boule de Braise |

Pour débloquer Maître Charbon, il faut finir le mode Arcade.

## Arènes

- **Le Jardin de Mamie** : au coucher du soleil, sous la guirlande guinguette.
- **Le Grill de Minuit** : sur un toit en ville, à la nuit tombée.
- **La Bretelle d'Autoroute** : au pied d'un échangeur, avec des voitures qui passent en continu.
- **La Fournaise** : l'intérieur du barbecue, réservée au combat contre le boss en Arcade.

En Versus ordi et en 2 joueurs, on choisit l'arène après les combattants. La Bretelle d'Autoroute est sélectionnée par défaut, et l'option **?** tire une arène au hasard.

## Modes de jeu

- **Arcade** : affronte tous les grilladins à la suite, puis le boss dans *La Fournaise*.
- **Versus ordi** : un combat libre contre l'ordinateur, avec 4 niveaux de difficulté.
- **2 joueurs** : sur le même clavier, ou avec deux manettes.

## Classement interga-lactique

En **Arcade**, chaque combat rapporte des points :

- par round gagné : 1 000 + jusqu'à 2 000 selon la vie restante + 20 par seconde restante au chrono ;
- **Cuisson parfaite** (round gagné sans perdre de vie) : +3 000 ;
- combat gagné : +5 000, et +5 000 de plus pour une **Grillade finale** ;
- boss vaincu : +20 000.

Le total est multiplié selon la difficulté : ×1 en Facile, ×1,5 en Normal, ×2 en Difficile, ×2,5 en Infernal.

En fin de partie (abandon, fin du compte à rebours ou victoire finale), si le score entre dans le top 8, on saisit ses **3 initiales** : ↑ ↓ pour changer la lettre, ← → pour changer de case, ou directement au clavier. **Continuer** après une défaite remet le score à zéro, après avoir proposé d'enregistrer le score obtenu. Le tableau se consulte depuis l'accueil, dans **CLASSEMENT INTERGA-LACTIQUE**.

Le classement est **partagé en ligne** entre tous les joueurs, grâce à [Supabase](https://supabase.com/). Sans connexion, le jeu affiche les scores de l'appareil et garde les nouveaux scores en attente : il les envoie dès que le réseau revient.

### Mettre en place le classement en ligne

1. Crée un compte et un projet gratuit sur [supabase.com](https://supabase.com/).
2. Dans **SQL Editor**, colle le contenu de [`supabase.sql`](supabase.sql) et lance-le. Cela crée la table `scores` avec ses règles : 3 lettres, score plausible, ajout seulement. Personne ne peut modifier ni effacer les scores.
3. Dans **Project Settings → API**, copie l'**URL du projet** et la **clé publishable** (ou `anon`). Colle-les dans `ONLINE` en haut de la section Classement de `js/util.js`. Cette clé est faite pour être publique.

Tant que `ONLINE` est vide, le classement reste local à l'appareil.

Comme pour tout jeu qui tourne dans le navigateur, un tricheur motivé peut envoyer un faux score. Les règles de la base limitent seulement les valeurs possibles. Pour effacer un score, utilise **Table Editor** dans Supabase.

## Commandes

| Action | Tactile | Clavier | Manette |
|---|---|---|---|
| Se déplacer / sauter / s'accroupir | Croix directionnelle | Flèches ou ZQSD | Croix / stick |
| Poing | POING | J | X / □ |
| Pied | PIED | K | A / ✕ |
| Garde | GARDE | L | Gâchettes |
| Spécial | SPÉCIAL | I | B / ○ |
| Pot de yaourt | YAOURT | O | Y / △ |
| Pause | ⏸ | Échap / P | Start |

En 2 joueurs au clavier, J1 joue avec ZQSD + F G H T Y et J2 avec les flèches + B N M , . (ou le pavé numérique 1 2 3 0 4).

**Coups :**
- ↓ + Poing : uppercut, qui fait décoller l'adversaire.
- ↓ + Pied : balayette. C'est une attaque basse : il faut se garder accroupi pour la bloquer.
- Pied en l'air : coup de pied sauté.
- Enchaînements : Poing → Poing → Pied → Spécial.
- **Pot de yaourt** : ton grilladin écrase un pot et projette du yaourt. Si l'adversaire est touché, il devient collant et ralentit pendant 5 secondes. Tu as 3 pots par round.
- **Jauge de Braise** : elle se remplit en frappant et en encaissant. Une fois pleine, la touche Spécial lance le **SUPER**.
- **Grillade finale** : quand l'annonceur crie « GRILLE-LE ! » à la fin du match, fais ↓ + Spécial pour la fatalité de ton grilladin, ou ↓ + Yaourt pour une fatalité surprise.

## Fatalités

| Grilladin | Fatalité (↓ + Spécial) | Ce qui se passe |
|---|---|---|
| Mettwurst | **En rondelles !** | Tranchage bavarois : l'adversaire finit en rondelles sur la planche. |
| Côte de Bœuf | **Haché menu !** | Un attendrisseur géant l'aplatit en steak, en trois coups. |
| Chipolata | **À l'apéro !** | Il rétrécit en saucisse cocktail, puis se fait planter un cure-dent. |
| Brochette | **Tourne-broche !** | Embroché et rôti au-dessus des flammes : « ça tourne mal pour toi ». |
| Merguez | **Harissa-kiri !** | Il vire au rouge, gonfle… et explose. Trop pimenté pour ce monde. |
| Pilon | **Mise en orbite !** | Un uppercut le transforme en étoile : « une étoile est cuite ». |
| Maître Charbon | **Bien cuit !** | Carbonisé à cœur. |

Fatalités surprises (↓ + Yaourt), tirées au hasard : **Casse-croûte !** (l'adversaire finit en hot-dog), **Moutardé !** (la moutarde lui monte au nez, jusqu'à l'éternuement fatal) et **Mis en pot !** (un pot de yaourt géant, date limite dépassée).

Les combats sont aussi pleins de bruitages de BD (« BAM-BOUDIN ! », « PAN-CETTA ! »). L'annonceur commente chaque K.O., chaque combo est noté de « SAIGNANT » à « CHARBONNADE », et chaque grilladin a ses répliques de victoire.

## Installer sur Android (hors ligne)

1. Ouvre le lien du jeu dans **Chrome**.
2. Ouvre le menu ⋮ et choisis **« Ajouter à l'écran d'accueil »** (ou **« Installer l'application »**).
3. Lance le jeu une première fois avec internet pour qu'il soit mis en cache. Ensuite, il marche en mode avion.

Pour obtenir un vrai fichier **APK** ou publier sur le Play Store, donne l'URL du jeu à [PWABuilder](https://www.pwabuilder.com/). Il génère un paquet Android (TWA) à partir de la PWA.

## Technique

- HTML5 Canvas et JavaScript, sans dépendances ni étape de compilation.
- Les personnages, les projectiles et les accessoires des fatalités sont en **3D** : un petit moteur WebGL fait maison (`js/render3d.js`) construit les volumes, les éclaire selon l'arène et ajoute un contour façon dessin animé. Chaque personnage est rendu à part puis collé dans la scène 2D. Les règles du combat et les zones de frappe ne changent pas.
- Sans WebGL, ou avec **Options → Graphismes : 2D** (utile sur un vieux téléphone), le jeu revient au dessin 2D.
- Tous les graphismes sont dessinés par le code (aucune image, sauf l'icône) et les sons sont synthétisés avec WebAudio.
- Une PWA : un `manifest.webmanifest` et un service worker (`sw.js`) pour jouer hors ligne.
- Le jeu marche aussi en double-cliquant simplement sur `index.html`.

```
index.html, style.css, manifest.webmanifest, sw.js
js/util.js      constantes, réglages sauvegardés
js/audio.js     bruitages, musique et voix de l'annonceur
js/input.js     clavier, tactile, manettes
js/roster.js    les combattants et leurs coups
js/draw.js      poses des personnages et dessin 2D (repli)
js/render3d.js  moteur 3D WebGL : modèles, éclairage, accessoires
js/stage.js     les arènes
js/fighter.js   physique et états d'un combattant
js/ai.js        intelligence artificielle
js/fatal.js     les fatalités et la réserve de jeux de mots
js/fight.js     déroulement d'un match
js/ui.js        menus et manette tactile
js/main.js      écrans et boucle principale
```

Mode démo, ordi contre ordi : `index.html#demo=mett,boeuf,0`.

### Publier une mise à jour

Pour que les joueurs reçoivent une nouvelle version, il faut changer le numéro de version à trois endroits : `VERSION` dans `js/util.js`, `CACHE` dans `sw.js`, et les `?v=` dans `index.html`. Ensuite, pousser sur `main`. Le jeu se recharge tout seul quand une nouvelle version est disponible.
