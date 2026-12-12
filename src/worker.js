import { DurableObject } from "cloudflare:workers";
import { initSchema, handleApi } from "./api.js";
import { renderPayPage } from "./pages.js";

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

const groupFor = (env) => env.GROUP.get(env.GROUP.idFromName("main"));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return groupFor(env).fetch(request);
    }

    // Short pay links like /p/x7k2abcd: the pay page, with a preview card for texts.
    const m = url.pathname.match(/^\/p\/([A-Za-z0-9]{6,20})\/?$/);
    if (m) {
      const res = await groupFor(env).fetch(new Request(new URL(`/api/pay/${m[1]}`, url)));
      const info = res.ok ? await res.json() : null;
      const page = await env.ASSETS.fetch(new Request(new URL("/pay", url)));
      const html = renderPayPage(await page.text(), info, url.origin);
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }

    // The main link ("/").
    if (url.pathname === "/") {
      // ===== CLASS PROJECT (BMIS 235): delete from here... =====
      // Shows the class project page (public/project/) at the main link.
      return env.ASSETS.fetch(new Request(new URL("/project/", url), request));
      // ===== ...to here after presenting, along with the public/project folder. =====
      // Without the class page, the main link opens the app.
      // eslint-disable-next-line no-unreachable
      return Response.redirect(new URL("/app", url), 302);
    }

    // Everything else is the web pages themselves (files in /public).
    return env.ASSETS.fetch(request);
  },
};
