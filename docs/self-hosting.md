# Self-hosting

Geodo is built to run on your own server. `infra/docker-compose.yml` starts the whole stack: PostgreSQL (pgvector), the API, the web app and the static site. Your books live in the `geodo_files` volume and the database in `geodo_db`.

## Quick start

```sh
git clone https://github.com/vinimvarjao/geodo.git
cd geodo
cp infra/.env.example infra/.env     # set POSTGRES_PASSWORD, PUBLIC_URL, CORS_ORIGIN, VITE_API_URL
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

The API applies database migrations on start and `/health` reports the database status. Put a reverse proxy with HTTPS in front of the API and the web app (the API listens on port 3000, the web app and site on port 80).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Database password. Required: compose refuses to start without it. |
| `PUBLIC_URL` | Public address of the API, for example `https://api.example.com`. Used as the OAuth issuer for the [connector](mcp.md). |
| `CORS_ORIGIN` | Comma-separated list of origins allowed to call the API: your web app address plus `https://localhost,capacitor://localhost` for the Android app. |
| `VITE_API_URL` | API address baked into the web app at build time. Rebuild the `app` service if it changes. |
| `NEWS_WORKERS` | Set to `off` to disable the background news ingestion and ranking workers (useful on low-CPU hosts). |
| `NEWS_FETCH_MINUTES` | How often feeds are fetched, in minutes (default 60). |

`POSTGRES_USER`, `POSTGRES_DB` and `MAX_FILE_BYTES` (largest book file, default 300 MB) are optional.

## Coolify

1. Create a resource from the GitHub repository with the **Docker Compose** build pack.
2. Set **Base directory** to `/infra` and **Docker Compose location** to `/docker-compose.yml`.
3. Add the environment variables above.
4. Assign domains: `site` and `app` on port 80, and `api` with an explicit port, for example `https://api.example.com:3000`. Without `:3000` the proxy sends traffic to the wrong port.
5. Deploy. Point the Android app and the web app at your API under **Profile -> Account and sync**.

## Backups

Back up the `geodo_db` (database) and `geodo_files` (book files) volumes. Everything else is rebuilt from the repository.
