# Infra

`docker-compose.yml` runs the full stack: `postgres` (pgvector/pgvector:pg17), `api`, `app` (Vite SPA behind nginx with SPA fallback) and `site` (static Astro build behind nginx). Database and book files live in the named volumes `geodo_db` and `geodo_files`.

## Domains

| Service | Domain | Container port |
| --- | --- | --- |
| site | https://geodo.forjacorp.com | 80 |
| app | https://geodo-app.forjacorp.com | 80 |
| api | https://geodo-api.forjacorp.com | 3000 |

## Deploy on Coolify

1. Create a new resource from the GitHub repository and choose the **Docker Compose** build pack.
2. Set the base directory to `/infra` and the compose file location to `/docker-compose.yml` (the build contexts point one level up, to the repository root).
3. In the environment variables, copy the keys from `infra/.env.example` and set `POSTGRES_PASSWORD` to a strong random value.
4. Assign domains to the services: `site` to `https://geodo.forjacorp.com`, `app` to `https://geodo-app.forjacorp.com`, `api` to `https://geodo-api.forjacorp.com:3000`.
5. Point the three DNS records at the Coolify server, then deploy.
6. The API applies database migrations on start, and `/health` reports database status. `VITE_API_URL` is baked into the app at build time, so redeploy `app` if it changes.

## Local

```sh
cp infra/.env.example infra/.env   # fill in POSTGRES_PASSWORD
docker compose -f infra/docker-compose.yml --env-file infra/.env up --build
```
