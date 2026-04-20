import { Hono } from "hono";
import { publicRoutes } from "./routes/public";
import { adminRoutes } from "./routes/admin";
import type { Bindings } from "./types";

const app = new Hono<{ Bindings: Bindings }>();

app.onError((err, c) => {
  console.error("unhandled error", err);
  return c.json({ error: "internal_error", message: err.message }, 500);
});

app.route("/api", publicRoutes);
app.route("/api/admin", adminRoutes);

// Anything else under /api is 404 — static assets are handled by Workers Assets.
app.notFound((c) => {
  if (new URL(c.req.url).pathname.startsWith("/api/")) {
    return c.json({ error: "not_found" }, 404);
  }
  // Fallback: let static assets handle it.
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Bindings>;
