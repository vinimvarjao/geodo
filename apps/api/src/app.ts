import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env.js";

export interface AppDeps {
  env: Pick<Env, "corsOrigin">;
  checkDb: () => Promise<void>;
}

const notImplemented = (name: string) => {
  const router = new Hono();
  router.all("*", (c) => c.json({ error: "not_implemented", route: name }, 501));
  return router;
};

export function createApp({ env, checkDb }: AppDeps) {
  const app = new Hono();

  app.use("*", cors({ origin: env.corsOrigin }));

  app.get("/health", async (c) => {
    try {
      await checkDb();
      return c.json({ status: "ok", db: "up" });
    } catch {
      return c.json({ status: "error", db: "down" }, 503);
    }
  });

  app.route("/sync", notImplemented("sync"));
  app.route("/files", notImplemented("files"));
  app.route("/mcp", notImplemented("mcp"));

  return app;
}
