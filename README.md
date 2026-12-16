# F1 — Formule 1, saison 2026

Site non officiel sur le championnat du monde de Formule 1 : les écuries de la saison,
le calendrier des 23 Grands Prix avec le tracé de chaque circuit, et l'histoire du
championnat.

![Aperçu de la page d'accueil](apercu.jpg)

En ligne : https://dunandchatellet.fr/f1/

## Qui a écrit quoi

Ce site a été codé avec l'IA (Claude Code). Il fait partie de mon
[portfolio](https://dunandchatellet.fr/projets.html), où il porte la mention « Codé avec l'IA ».

## Les pages

| Page | Contenu |
| --- | --- |
| Accueil | Compte à rebours avant le prochain Grand Prix (ou message de fin de saison) et classement des pilotes |
| Écuries | Les 11 écuries de 2026 et leurs pilotes |
| Calendrier | Les 23 Grands Prix, avec le tracé de chaque circuit, le programme ou le classement |
| Histoire | Les grandes époques du championnat, avec deux photos d'archive |

## Comment c'est fait

HTML, CSS et JavaScript, sans bibliothèque ni étape de compilation : les fichiers du dossier
sont ceux du site en ligne. Les titres et les textes sont dans le HTML. Le JavaScript ajoute
les données de la saison en copiant les `<template>` de chaque page.

| Fichier | Rôle |
| --- | --- |
| `index.html`, `ecuries/`, `calendrier/`, `histoire/` | Les quatre pages |
| `style.css` | Toute la mise en forme |
| `js/calculs.js` | Les règles de calcul : calendrier, classements, écarts à l'arrivée |
| `js/libelles.js` | Les noms français des Grands Prix et des pays |
| `js/commun.js` | Chargement des données, tracés, compte à rebours |
| `js/accueil.js`, `ecuries.js`, `calendrier.js`, `histoire.js` | Un script par page |
| `data/saison.json`, `data/circuits.json` | Données de secours et tracés, écrits par le script Python |
| `scripts/` | Récupération des données et des photos, en Python |

## D'où viennent les données

- [Jolpica-F1](https://jolpi.ca/) : calendrier, classements pilotes et constructeurs.
- [OpenF1](https://openf1.org/) : grille, couleurs des écuries et tracé de Madrid.
- [MultiViewer](https://multiviewer.app/) : géométrie des autres tracés.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) : tracé de Sepang, licence ODbL.
- Photos d'archive : fonds Anefo, licence CC0.

Jolpica et OpenF1 sont interrogés par le navigateur du visiteur au chargement de la page.
Si l'un des deux ne répond pas, le site affiche la dernière sauvegarde (`data/saison.json`)
et le signale. Les réponses sont affichées comme du texte, jamais comme du HTML.

Les deux sources ne s'accordent pas toujours : le calendrier de Jolpica fait foi.

## Développer

Le site est prévu pour l'adresse `/f1/`. Sous Windows, depuis le dossier qui contient `F1` :

```bash
python -m http.server 8000
```

puis ouvrir http://localhost:8000/f1/.

Les scripts Python n'ont besoin d'aucune installation. Node.js ne sert qu'à lancer le test
des règles de calcul.

```bash
python scripts/fetch_data.py     # régénère data/saison.json et data/circuits.json
python scripts/fetch_images.py   # cherche des photos libres de droits sur Wikimedia Commons
python tests/test_donnees.py     # vérifie les données, les tracés et les pages
node tests/calculs.test.js       # vérifie les règles de calcul
```

## Mettre en ligne

Envoyer par FTP `.htaccess`, `index.html`, `style.css`, `apercu.jpg`, `favicon.svg` et les
dossiers `ecuries`, `calendrier`, `histoire`, `js`, `data`, `fonts` et `img`. Le reste
(`scripts`, `tests`, `README.md`, `.git`) n'a rien à faire sur le serveur.

Après une modification du CSS, du JavaScript ou des données, changer le numéro `?v=` partout
(les quatre pages et les fichiers de `js/`), sinon les visiteurs gardent l'ancienne version.
`tests/test_donnees.py` signale un oubli.

## Changer de saison

1. Mettre la nouvelle année dans `SEASON` (`js/commun.js` et `scripts/fetch_data.py`) et
   compléter `CIRCUIT_KEYS` pour les nouveaux circuits.
2. Lancer `python scripts/fetch_data.py`.
3. Dans les quatre pages, changer l'année et les textes qui citent la saison. Sur l'accueil et
   le calendrier, déplacer l'attribut `hidden` de `#prochain` vers `#fin-de-saison`.
4. Changer le numéro `?v=` et relancer les tests.

## Mentions

Site non officiel, sans lien avec la Formula One World Championship Limited. Les noms
d'écuries et de Grands Prix sont cités à titre informatif. Aucune image officielle n'est
reproduite.

---

Pierre Dunand-Chatellet — [tous mes projets](https://dunandchatellet.fr/projets.html)
