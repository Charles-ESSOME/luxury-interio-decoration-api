# Déploiement

Chaque dépôt (api, frontend, admin) a un workflow `.github/workflows/ci-cd.yml` :

1. **ci** : `npm ci`, tests unitaires, build (sur chaque PR et chaque push).
2. **docker** : construit `Dockerfile.prod`. Sur une PR l'image est seulement construite ;
   sur `master` ou un tag `v*` elle est publiée sur GHCR
   (`ghcr.io/charles-essome/luxury-interio-decoration-<dépôt>`, tags `sha-<commit>` et `latest`).
3. **deploy** : se connecte en SSH au serveur et met à jour son service dans la pile
   `docker-compose.ghcr.yml` (`backend`, `frontend` ou `admin`). Ne tourne que si la variable
   de dépôt `DEPLOY_ENABLED` vaut `true`.

## Hypothèse d'hébergement

Un serveur Linux (VPS) avec Docker et Docker Compose v2, un reverse proxy HTTPS devant les ports
locaux 8098 (site), 8099 (admin) et 3002 (API). Les Nginx du site et de l'admin envoient `/api/*`
au conteneur `backend:3000`. À adapter si la cible est différente (Render, Fly.io, Kubernetes…).

## Installation en place (VPS actuel)

La pile tourne déjà dans `/home/realtech/luxury-interior-decoration` (utilisateur `realtech`,
conteneurs `luxury_*_prod`, Nginx de l'hôte pour `luxury-decor.boutikcam.com` et
`admin-luxury-decor.boutikcam.com`). Le pipeline s'y branche ainsi :

- `DEPLOY_PATH` = `/home/realtech/luxury-interior-decoration`, `DEPLOY_USER` = `realtech`.
- Le fichier `.env.prod` existant est réutilisé, jamais modifié.
- Le workflow copie `docker-compose.ghcr.yml` à côté de l'ancien `docker-compose.prod.yml`
  sans le remplacer, et réutilise le nom de projet Compose des conteneurs en place
  (lu sur `luxury_mongo_prod`) : mêmes volumes, donc mêmes données Mongo et uploads.
- Le conteneur `luxury_redis_prod` n'est plus décrit (le code ne l'utilise pas) : il reste
  en marche tant qu'on ne le supprime pas.
- Seules les anciennes images de ces dépôts sont nettoyées ; les autres applications du serveur
  ne sont pas touchées.

Pour revenir à l'ancienne méthode (build sur le serveur) :
`docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build`.

## Préparer un nouveau serveur (une fois)

```bash
sudo mkdir -p /opt/luxury-interior && sudo chown "$USER" /opt/luxury-interior
cd /opt/luxury-interior
# copier deploy/.env.prod.example ici sous le nom .env.prod et le remplir
```

Le workflow de l'API copie `docker-compose.ghcr.yml` dans ce dossier à chaque déploiement.
L'utilisateur SSH doit pouvoir lancer `docker` (groupe `docker`).

## Configurer GitHub (dans chacun des trois dépôts)

*Settings → Environments → New environment* : `production` (ajouter des reviewers si on veut une
validation manuelle avant chaque mise en production), puis ses secrets :

| Secret | Exemple |
|---|---|
| `DEPLOY_HOST` | `203.0.113.10` |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_SSH_KEY` | clé privée OpenSSH dont la clé publique est dans `~/.ssh/authorized_keys` du serveur |
| `DEPLOY_PATH` | `/opt/luxury-interior` |
| `DEPLOY_PORT` | facultatif, `22` par défaut |

*Settings → Secrets and variables → Actions → Variables* : `DEPLOY_ENABLED` = `true`.

Ordre conseillé pour le premier déploiement : API d'abord (elle installe le fichier compose et
démarre MongoDB), puis frontend et admin. Chaque workflow peut être relancé à la main via
*Actions → CI/CD → Run workflow*.

## Revenir à une version précédente

Sur le serveur, remettre l'ancien tag dans `.env.images` (ex. `BACKEND_IMAGE=ghcr.io/...:sha-<commit>`) puis :

```bash
docker compose -p luxury-interior-decoration --env-file .env.prod --env-file .env.images -f docker-compose.ghcr.yml up -d backend
```
