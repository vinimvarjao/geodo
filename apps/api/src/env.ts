export interface Env {
  port: number;
  databaseUrl: string;
  filesDir: string;
  corsOrigin: string;
  maxFileBytes: number;
  publicUrl: string;
}

export const DEFAULT_CORS_ORIGIN =
  "https://geodo-app.forjacorp.com,https://localhost,capacitor://localhost";

export const DEFAULT_PUBLIC_URL = "https://geodo-api.forjacorp.com";

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const maxFileBytes = Number(source.MAX_FILE_BYTES ?? 300 * 1024 * 1024);
  if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes <= 0) {
    throw new Error("MAX_FILE_BYTES must be a positive integer");
  }
  let publicUrl: URL;
  try {
    publicUrl = new URL(source.PUBLIC_URL || DEFAULT_PUBLIC_URL);
  } catch {
    throw new Error("PUBLIC_URL must be an absolute URL");
  }
  return {
    port: Number(source.PORT ?? 3000),
    databaseUrl,
    filesDir: source.FILES_DIR ?? "/data/files",
    corsOrigin: source.CORS_ORIGIN || DEFAULT_CORS_ORIGIN,
    maxFileBytes,
    publicUrl: publicUrl.origin + publicUrl.pathname.replace(/\/+$/, ""),
  };
}
