# Arpent

**Le site : [arpent-499.pages.dev](https://arpent-499.pages.dev)**

Les prix des appartements à Paris, sur une carte, et une estimation pour le vôtre. Le site s'appuie sur les ventes officielles publiées par l'État et se met à jour à chaque nouvelle livraison.

![La carte des 80 quartiers de Paris, colorés selon le prix médian au m²](docs/capture-marche.png)

## Ce que fait le site

- **Marché** : prix médian au m² des 80 quartiers, évolution sur cinq ans environ, par quartier et comparée à Paris, filtres par période, surface et nombre de pièces. La carte montre au choix les quartiers ou toutes les ventes en points.
- **Estimer un bien** : une adresse, une surface, un nombre de pièces et, si on le connaît, l'étage donnent un prix, une fourchette, les raisons de ce prix et les ventes comparables.
- **Méthode** : précision mesurée, limites, sources.

## Précision

Mesurée sur 14 023 ventes de janvier à juin 2026, que le modèle n'avait jamais vues.

| | Erreur médiane |
|---|---|
| Modèle | 11,5 % |
| Prix médian du quartier multiplié par la surface | 12,7 % |

La fourchette contient le prix réel dans 81,8 % des cas, pour un objectif de 80 %. L'ascenseur, l'état et la vue sont absents des données officielles. L'étage l'est aussi, mais il a pu être retrouvé pour 17,8 % des ventes grâce aux diagnostics énergie. Le détail est dans [docs/resultats-modele.md](docs/resultats-modele.md).

## Fonctionnement

`pipeline/` (Python) télécharge les ventes, les trie, y ajoute l'étage quand il est retrouvé, le quartier, les stations et l'immeuble, entraîne trois modèles LightGBM (prix, bas et haut de la fourchette), puis écrit des fichiers JSON. `web/` (React, TypeScript, MapLibre) lit ces fichiers et fait tous les calculs dans le navigateur, sans serveur. Un test compare les deux sur 200 biens, avec une tolérance de 0,1 %.

Chaque lundi, une tâche GitHub Actions cherche une nouvelle livraison. S'il y en a une, elle réentraîne le modèle, relance les tests et republie le site. Elle s'arrête sans rien publier si le modèle ne bat plus le prix médian du quartier, si son erreur monte de plus de 2 points, si le nombre de ventes chute de plus de 20 % ou si l'étage est retrouvé deux fois moins souvent.

## Lancer le projet

Il faut Python 3.11 et Node 24.

```bash
pip install -e "pipeline[dev]"
cd pipeline
python -m arpent.demo --out ../web/public/data   # ventes inventées, 10 secondes
python -m arpent.run                             # ou vraies ventes : 600 Mo, puis 7 minutes de diagnostics
cd ../web
npm install
npm run dev
```

Tests : `python -m pytest` dans `pipeline/`, `npm test` et `npm run e2e` dans `web/`. En local, les tests d'interface utilisent Microsoft Edge.

## Mettre en ligne

1. Dans les réglages du dépôt GitHub, ajouter les secrets `CLOUDFLARE_API_TOKEN` (droit « Cloudflare Pages : Edit ») et `CLOUDFLARE_ACCOUNT_ID`.
2. Lancer « Mise à jour des ventes » à la main en cochant « Première mise en ligne ». Le projet Cloudflare Pages `arpent` est créé au passage.
3. Ajouter la variable `SITE_URL`, par exemple `https://arpent-499.pages.dev`. Sans elle, les mises à jour suivantes s'arrêtent avec une erreur.

Après un changement du code, relancer la même tâche en cochant « Republier ».

## Données

| Source | Usage |
|---|---|
| [Demandes de valeurs foncières géolocalisées](https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees) (Etalab, DGFiP) | ventes |
| [Base de données nationale des bâtiments](https://bdnb.io) (CSTB) | année, DPE, hauteur des immeubles |
| [Diagnostics de performance énergétique](https://data.ademe.fr/datasets/dpe03existant) (ADEME) | étage |
| [Île-de-France Mobilités](https://data.iledefrance-mobilites.fr) | stations |
| [Paris Data](https://opendata.paris.fr) | quartiers |
| [Géoplateforme](https://geoservices.ign.fr) (IGN) | recherche d'adresse |
| [OpenFreeMap](https://openfreemap.org), [OpenStreetMap](https://www.openstreetmap.org/copyright) | fond de carte |

Les conditions d'utilisation des ventes interdisent d'identifier les personnes concernées et de laisser les moteurs de recherche indexer les données. Ce dépôt ne contient donc aucune vente, les positions publiées sont arrondies à une trentaine de mètres, l'étage retrouvé n'est jamais publié, et le site sert `/data/` avec l'en-tête `noindex`.

Conçu et réalisé par Raphaël Holz.
