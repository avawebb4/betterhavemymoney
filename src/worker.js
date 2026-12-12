import { DurableObject } from "cloudflare:workers";
import { initSchema, handleApi } from "./api.js";

// One shared "group" that holds the database for everyone.
export class Group extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    initSchema(this.sql);
  }

  async fetch(request) {
    try {
      return await handleApi(request, this.sql);
    } catch (e) {
      console.error(e);
      return new Response(JSON.stringify({ error: "Something went wrong. Try again." }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const group = env.GROUP.get(env.GROUP.idFromName("main"));
      return group.fetch(request);
    }
    // Everything else is the web page itself (files in /public).
    return env.ASSETS.fetch(request);
  },
};
