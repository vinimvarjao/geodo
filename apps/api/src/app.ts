import type { Database } from "@geodo/db";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAuth, type AppEnv, type AuthOptions } from "./auth.js";
import { createBooksRouter } from "./books.js";
import { createSyncRouter } from "./sync.js";
import type { Env } from "./env.js";
import { createFileService, createFilesRouter } from "./files.js";
import { HttpError } from "./http.js";
import type { FileStorage } from "./storage.js";

export interface AppDeps {
  env: Pick<Env, "corsOrigin" | "maxFileBytes">;
  db: Database;
  storage: FileStorage;
  checkDb: () => Promise<void>;
  auth?: AuthOptions;
}

const notImplemented = (name: string) => {
  const router = new Hono<AppEnv>();
  router.all("*", (c) => c.json({ error: "not_implemented", route: name }, 501));
  return router;
};

export function createApp({ env, db, storage, checkDb, auth: authOpts }: AppDeps) {
  const app = new Hono<AppEnv>();
  const origins = env.corsOrigin.split(",").map((s) => s.trim()).filter(Boolean);

  app.use(
    "*",
    cors({
      origin: origins,
      allowMethods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type", "Content-Range", "Range", "If-None-Match", "Upload-Offset"],
      exposeHeaders: ["ETag", "Content-Range", "Content-Length", "Accept-Ranges", "Upload-Offset", "Retry-After"],
      maxAge: 600,
    }),
  );

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code, ...err.extra }, err.status);
    console.error("unhandled error", err instanceof Error ? err.message : "unknown");
    return c.json({ error: "internal_error" }, 500);
  });

  app.get("/health", async (c) => {
    try {
      await checkDb();
      return c.json({ status: "ok", db: "up" });
    } catch {
      return c.json({ status: "error", db: "down" }, 503);
    }
  });

  const { router: authRouter, requireAuth } = createAuth(db, authOpts);
  app.route("/auth", authRouter);

  const files = createFileService(storage, env.maxFileBytes);
  const filesRouter = createFilesRouter(storage, files, env.maxFileBytes);
  const booksRouter = createBooksRouter(db, storage, files);

  const protectedApp = new Hono<AppEnv>();
  protectedApp.use("*", requireAuth);
  protectedApp.route("/files", filesRouter);
  protectedApp.route("/books", booksRouter);
  protectedApp.route("/sync", createSyncRouter(db));
  protectedApp.route("/mcp", notImplemented("mcp"));
  app.route("/", protectedApp);

  return app;
}
