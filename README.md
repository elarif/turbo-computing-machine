# Kakooma

Jeu de maths local et hors ligne : dans une grille de 12 nombres, trouve les
deux nombres qui s'additionnent (ou se multiplient) pour donner un troisième
nombre de la grille. Chaque page a une solution unique garantie.

Installable comme PWA (GitHub Pages) : `Installer l'application` dans le
menu du navigateur, puis jouable sans connexion.

## Jouer

- https://elarif.github.io/turbo-computing-machine/
- Modes : Addition, Multiplication. Chrono par page, série de bonnes réponses
  = multiplicateur, 3 erreurs = fin de partie.

## Development

```sh
npm install
npm test     # génération : solution unique + valeurs distinctes
npm run icons
```

Déploiement : push sur `main` → workflow GitHub Pages
(`.github/workflows/pages.yml`), version du build stampée dans le cache du
service worker.
