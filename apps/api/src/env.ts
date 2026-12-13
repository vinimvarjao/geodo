export interface Env {
  port: number;
  databaseUrl: string;
  filesDir: string;
  corsOrigin: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  return {
    port: Number(source.PORT ?? 3000),
    databaseUrl,
    filesDir: source.FILES_DIR ?? "/data/files",
    corsOrigin: source.CORS_ORIGIN ?? "https://geodo-app.forjacorp.com",
  };
}
