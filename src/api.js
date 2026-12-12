// All of the app's server logic: the group passcode, people and charges.
// It runs inside one Durable Object ("the group"), which keeps everything in
// a small SQLite database so every friend sees the same list.

const enc = new TextEncoder();
const MAX_CENTS = 1_000_000; // $10,000 cap per charge, to catch typos
const SESSION_DAYS = 180;
const OWNER_SESSION_DAYS = 30;
const SEASON_CHOICES = ["auto", "winter", "spring", "summer", "fall"];
export const AVATARS = ["🐰", "🦊", "🐻", "🐼", "🐨", "🐸", "🐥", "🦔", "🐿️", "🦉", "🐱", "🐶", "🐧", "🦌", "🐝", "🐢", "🦆", "🐞", "🐌", "🦋"];

export function initSchema(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS owner_sessions (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    venmo TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`);
  sql.exec(`CREATE TABLE IF NOT EXISTS pay_links (
    code TEXT PRIMARY KEY,
    creditor_id INTEGER NOT NULL,
    debtor_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (creditor_id, debtor_id)
  )`);
  // Added later: each person's animal avatar. Safe to run again (fails quietly if it's already there).
  try {
    sql.exec(`ALTER TABLE people ADD COLUMN avatar TEXT NOT NULL DEFAULT ''`);
  } catch {}
  sql.exec(`CREATE TABLE IF NOT EXISTS charges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    creditor_id INTEGER NOT NULL,
    debtor_id INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL,
    claimed_at INTEGER,
    paid_at INTEGER
  )`);
  // Added later: 1 when a charge was cleared by netting out instead of paying.
  try {
    sql.exec(`ALTER TABLE charges ADD COLUMN netted INTEGER NOT NULL DEFAULT 0`);
  } catch {}
}

// ---------- small helpers ----------

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
const fail = (message, status = 400) => json({ error: message }, status);

const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));
const randomHex = (n) => toHex(crypto.getRandomValues(new Uint8Array(n)));

async function hashPasscode(passcode, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: 100000 },
    key,
    256
  );
  return toHex(new Uint8Array(bits));
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const rows = (sql, q, ...args) => sql.exec(q, ...args).toArray();
const first = (sql, q, ...args) => rows(sql, q, ...args)[0] ?? null;
const getMeta = (sql, key) => first(sql, "SELECT value FROM meta WHERE key = ?", key)?.value ?? null;
const setMeta = (sql, key, value) =>
  sql.exec("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value));

function cleanName(v) {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  if (!s || s.length > 40) return null;
  return s;
}
function cleanVenmo(v) {
  const s = String(v ?? "").trim().replace(/^@/, "");
  if (s && !/^[A-Za-z0-9_-]{1,30}$/.test(s)) return null;
  return s;
}
function cleanPhone(v) {
  const raw = String(v ?? "").trim();
  if (!raw) return "";
  const s = raw.replace(/[^\d+]/g, "");
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return s;
}
function cleanAvatar(v) {
  const s = String(v ?? "");
  return s === "" || AVATARS.includes(s) ? s : null;
}
function toCents(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  if (cents <= 0 || cents > MAX_CENTS) return null;
  return cents;
}

function personRow(p) {
  return { id: p.id, name: p.name, venmo: p.venmo, phone: p.phone, avatar: p.avatar || "" };
}

const CODE_CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

// One private pay link for each "who owes who" pair, reused for every reminder.
function payLinkFor(sql, creditorId, debtorId) {
  const row = first(sql, "SELECT code FROM pay_links WHERE creditor_id = ? AND debtor_id = ?", creditorId, debtorId);
  if (row) return row.code;
  const code = newCode();
  sql.exec("INSERT INTO pay_links (code, creditor_id, debtor_id, created_at) VALUES (?, ?, ?, ?)", code, creditorId, debtorId, Date.now());
  return code;
}

// What the pay page shows: who is owed, and the unpaid charges.
export function payInfo(sql, code) {
  const link = first(sql, "SELECT * FROM pay_links WHERE code = ?", code);
  if (!link) return null;
  const creditor = first(sql, "SELECT * FROM people WHERE id = ?", link.creditor_id);
  const debtor = first(sql, "SELECT * FROM people WHERE id = ?", link.debtor_id);
  if (!creditor || !debtor) return null;
  const charges = rows(
    sql,
    "SELECT * FROM charges WHERE creditor_id = ? AND debtor_id = ? AND status != 'paid' ORDER BY created_at",
    link.creditor_id,
    link.debtor_id
  ).map(chargeRow);
  return {
    creditor: { name: creditor.name, venmo: creditor.venmo, avatar: creditor.avatar || "" },
    debtor: { name: debtor.name, avatar: debtor.avatar || "" },
    charges: charges.map((c) => ({ id: c.id, amountCents: c.amountCents, note: c.note, status: c.status, createdAt: c.createdAt })),
    season: currentSeason(sql),
  };
}
function chargeRow(c) {
  return {
    id: c.id,
    creditorId: c.creditor_id,
    debtorId: c.debtor_id,
    amountCents: c.amount_cents,
    note: c.note,
    status: c.status,
    createdAt: c.created_at,
    claimedAt: c.claimed_at,
    paidAt: c.paid_at,
    netted: !!c.netted,
  };
}

async function readBody(request) {
  try {
    return (await request.json()) ?? {};
  } catch {
    return {};
  }
}

function newSession(sql, table = "sessions") {
  const token = randomHex(24);
  sql.exec(`INSERT INTO ${table} (token, created_at) VALUES (?, ?)`, token, Date.now());
  return token;
}

function bearer(request) {
  const auth = request.headers.get("authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : "";
}

function isLoggedIn(sql, request) {
  const token = bearer(request);
  if (!token) return false;
  const row = first(sql, "SELECT created_at FROM sessions WHERE token = ?", token);
  if (!row) return false;
  return Date.now() - row.created_at < SESSION_DAYS * 86400000;
}

function isOwner(sql, request) {
  const token = bearer(request);
  if (!token) return false;
  const row = first(sql, "SELECT created_at FROM owner_sessions WHERE token = ?", token);
  if (!row) return false;
  return Date.now() - row.created_at < OWNER_SESSION_DAYS * 86400000;
}

async function checkSecret(sql, value, hashKey, saltKey) {
  const hash = getMeta(sql, hashKey);
  if (hash === null) return false;
  const attempt = await hashPasscode(String(value ?? ""), getMeta(sql, saltKey));
  return sameString(attempt, hash);
}

async function setSecret(sql, value, hashKey, saltKey) {
  const salt = randomHex(16);
  setMeta(sql, saltKey, salt);
  setMeta(sql, hashKey, await hashPasscode(value, salt));
}

const goodPasscode = (v) => typeof v === "string" && v.length >= 6 && v.length <= 100;
const goodOwnerPassword = (v) => typeof v === "string" && v.length >= 8 && v.length <= 100;
const currentSeason = (sql) => getMeta(sql, "season") || "auto";

// Simple brake on passcode guessing: at most 20 wrong tries per 10 minutes.
function tooManyFailures(sql) {
  const windowStart = Number(getMeta(sql, "fail_window") || 0);
  const count = Number(getMeta(sql, "fail_count") || 0);
  return Date.now() - windowStart < 600000 && count >= 20;
}
function recordFailure(sql) {
  const now = Date.now();
  const windowStart = Number(getMeta(sql, "fail_window") || 0);
  if (now - windowStart >= 600000) {
    setMeta(sql, "fail_window", now);
    setMeta(sql, "fail_count", 1);
  } else {
    setMeta(sql, "fail_count", Number(getMeta(sql, "fail_count") || 0) + 1);
  }
}

// ---------- the API ----------

export async function handleApi(request, sql) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  // --- no passcode needed for these ---
  if (method === "GET" && path === "/status") {
    return json({
      setup: getMeta(sql, "pass_hash") !== null,
      ownerSet: getMeta(sql, "owner_hash") !== null,
      season: currentSeason(sql),
    });
  }

  if (method === "POST" && path === "/setup") {
    if (getMeta(sql, "pass_hash") !== null) return fail("This group already has a passcode.", 409);
    const { passcode, ownerPassword } = await readBody(request);
    if (!goodPasscode(passcode)) return fail("Pick a group passcode with at least 6 characters.");
    if (!goodOwnerPassword(ownerPassword)) return fail("Pick an owner password with at least 8 characters.");
    if (ownerPassword === passcode) return fail("Your owner password should be different from the group passcode.");
    await setSecret(sql, passcode, "pass_hash", "pass_salt");
    await setSecret(sql, ownerPassword, "owner_hash", "owner_salt");
    return json({ token: newSession(sql) });
  }

  // For a group set up before owner passwords existed: someone with the group
  // passcode can claim the owner role once.
  if (method === "POST" && path === "/owner/claim") {
    if (getMeta(sql, "pass_hash") === null) return fail("Set up the group first.", 409);
    if (getMeta(sql, "owner_hash") !== null) return fail("This group already has an owner.", 409);
    if (tooManyFailures(sql)) return fail("Too many wrong tries. Wait 10 minutes and try again.", 429);
    const { passcode, ownerPassword } = await readBody(request);
    if (!(await checkSecret(sql, passcode, "pass_hash", "pass_salt"))) {
      recordFailure(sql);
      return fail("That group passcode isn't right.", 401);
    }
    if (!goodOwnerPassword(ownerPassword)) return fail("Pick an owner password with at least 8 characters.");
    if (ownerPassword === passcode) return fail("Your owner password should be different from the group passcode.");
    await setSecret(sql, ownerPassword, "owner_hash", "owner_salt");
    return json({ ownerToken: newSession(sql, "owner_sessions") });
  }

  if (method === "POST" && path === "/owner/login") {
    if (getMeta(sql, "owner_hash") === null) return fail("No owner password is set yet.", 409);
    if (tooManyFailures(sql)) return fail("Too many wrong tries. Wait 10 minutes and try again.", 429);
    const { password } = await readBody(request);
    if (!(await checkSecret(sql, password, "owner_hash", "owner_salt"))) {
      recordFailure(sql);
      return fail("That owner password isn't right.", 401);
    }
    return json({ ownerToken: newSession(sql, "owner_sessions") });
  }

  // --- owner-only ---
  if (path.startsWith("/owner/")) {
    if (!isOwner(sql, request)) return fail("Please log in as the owner.", 401);
    return handleOwner(request, sql, method, path);
  }

  if (method === "POST" && path === "/login") {
    if (getMeta(sql, "pass_hash") === null) return fail("The group isn't set up yet.", 409);
    if (tooManyFailures(sql)) return fail("Too many wrong tries. Wait 10 minutes and try again.", 429);
    const { passcode } = await readBody(request);
    if (!(await checkSecret(sql, passcode, "pass_hash", "pass_salt"))) {
      recordFailure(sql);
      return fail("That passcode isn't right.", 401);
    }
    return json({ token: newSession(sql) });
  }

  // --- pay links: anyone with the private link can see and mark that one debt ---
  let pm = path.match(/^\/pay\/([A-Za-z0-9]{6,20})$/);
  if (method === "GET" && pm) {
    const info = payInfo(sql, pm[1]);
    return info ? json(info) : fail("This pay link doesn't work anymore.", 404);
  }
  pm = path.match(/^\/pay\/([A-Za-z0-9]{6,20})\/claim$/);
  if (method === "POST" && pm) {
    const link = first(sql, "SELECT * FROM pay_links WHERE code = ?", pm[1]);
    if (!link) return fail("This pay link doesn't work anymore.", 404);
    const { ids } = await readBody(request);
    const open = rows(
      sql,
      "SELECT id FROM charges WHERE creditor_id = ? AND debtor_id = ? AND status = 'open'",
      link.creditor_id,
      link.debtor_id
    ).map((r) => r.id);
    // Mark just the charges they picked (or all of them if none were sent).
    const chosen = Array.isArray(ids) ? open.filter((id) => ids.map(Number).includes(id)) : open;
    if (!chosen.length) return fail("Pick at least one charge.");
    const now = Date.now();
    for (const id of chosen) sql.exec("UPDATE charges SET status = 'claimed', claimed_at = ? WHERE id = ?", now, id);
    return json({ ok: true, claimed: chosen.length });
  }

  // --- everything below needs the group passcode ---
  if (!isLoggedIn(sql, request)) return fail("Please enter the group passcode.", 401);

  if (method === "GET" && path === "/state") {
    const people = rows(sql, "SELECT * FROM people ORDER BY name COLLATE NOCASE").map(personRow);
    const charges = rows(
      sql,
      `SELECT * FROM charges
       WHERE status != 'paid' OR paid_at > ?
       ORDER BY created_at DESC`,
      Date.now() - 60 * 86400000 // keep 60 days of paid history
    ).map(chargeRow);
    const payLinks = {};
    for (const c of charges) {
      if (c.status === "paid") continue;
      const key = `${c.creditorId}-${c.debtorId}`;
      if (!payLinks[key]) payLinks[key] = payLinkFor(sql, c.creditorId, c.debtorId);
    }
    return json({ people, charges, payLinks, season: currentSeason(sql) });
  }

  if (method === "POST" && path === "/people") {
    const body = await readBody(request);
    const name = cleanName(body.name);
    const venmo = cleanVenmo(body.venmo);
    const phone = cleanPhone(body.phone);
    const avatar = cleanAvatar(body.avatar);
    if (!name) return fail("Enter a name (up to 40 characters).");
    if (venmo === null) return fail("Venmo usernames can only have letters, numbers, - and _.");
    if (phone === null) return fail("That phone number doesn't look right.");
    if (avatar === null) return fail("Pick one of the animals.");
    if (first(sql, "SELECT id FROM people WHERE name = ? COLLATE NOCASE", name)) {
      return fail(`${name} is already in the group.`, 409);
    }
    sql.exec("INSERT INTO people (name, venmo, phone, avatar, created_at) VALUES (?, ?, ?, ?, ?)", name, venmo, phone, avatar, Date.now());
    const person = first(sql, "SELECT * FROM people WHERE name = ? COLLATE NOCASE", name);
    return json({ person: personRow(person) }, 201);
  }

  let m = path.match(/^\/people\/(\d+)$/);
  if (method === "PUT" && m) {
    const id = Number(m[1]);
    const existing = first(sql, "SELECT * FROM people WHERE id = ?", id);
    if (!existing) return fail("That person isn't in the group.", 404);
    const body = await readBody(request);
    const name = body.name === undefined ? existing.name : cleanName(body.name);
    const venmo = body.venmo === undefined ? existing.venmo : cleanVenmo(body.venmo);
    const phone = body.phone === undefined ? existing.phone : cleanPhone(body.phone);
    const avatar = body.avatar === undefined ? existing.avatar || "" : cleanAvatar(body.avatar);
    if (!name) return fail("Enter a name (up to 40 characters).");
    if (venmo === null) return fail("Venmo usernames can only have letters, numbers, - and _.");
    if (phone === null) return fail("That phone number doesn't look right.");
    if (avatar === null) return fail("Pick one of the animals.");
    const clash = first(sql, "SELECT id FROM people WHERE name = ? COLLATE NOCASE AND id != ?", name, id);
    if (clash) return fail(`${name} is already in the group.`, 409);
    sql.exec("UPDATE people SET name = ?, venmo = ?, phone = ?, avatar = ? WHERE id = ?", name, venmo, phone, avatar, id);
    return json({ person: personRow(first(sql, "SELECT * FROM people WHERE id = ?", id)) });
  }

  if (method === "POST" && path === "/charges") {
    const body = await readBody(request);
    const creditorId = Number(body.creditorId);
    if (!first(sql, "SELECT id FROM people WHERE id = ?", creditorId)) return fail("Pick who you are first.");
    const debtorIds = [...new Set((Array.isArray(body.debtorIds) ? body.debtorIds : []).map(Number))].filter(
      (id) => id !== creditorId
    );
    if (!debtorIds.length) return fail("Pick at least one person who owes you.");
    for (const id of debtorIds) {
      if (!first(sql, "SELECT id FROM people WHERE id = ?", id)) return fail("One of those people isn't in the group.");
    }
    const note = String(body.note ?? "").trim().slice(0, 80);

    // "each": everyone owes the amount typed in.
    // "split": the total is divided evenly (optionally counting you as one of the people).
    let shares;
    if (body.mode === "split") {
      const total = toCents(body.amount);
      if (total === null) return fail("Enter an amount between $0.01 and $10,000.");
      const n = debtorIds.length + (body.includeMe ? 1 : 0);
      const base = Math.floor(total / n);
      let extra = total - base * n; // leftover pennies go to the first people
      shares = debtorIds.map(() => base + (extra-- > 0 ? 1 : 0));
      if (shares.some((c) => c <= 0)) return fail("That total is too small to split.");
    } else {
      const each = toCents(body.amount);
      if (each === null) return fail("Enter an amount between $0.01 and $10,000.");
      shares = debtorIds.map(() => each);
    }

    const now = Date.now();
    debtorIds.forEach((debtorId, i) => {
      sql.exec(
        "INSERT INTO charges (creditor_id, debtor_id, amount_cents, note, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)",
        creditorId,
        debtorId,
        shares[i],
        note,
        now
      );
    });
    return json({ created: debtorIds.length }, 201);
  }

  // Net out: when two people owe each other, clear both sides and leave one charge for the difference.
  if (method === "POST" && path === "/charges/net") {
    const { actorId, otherId } = await readBody(request);
    const a = Number(actorId), b = Number(otherId);
    if (!a || !b || a === b) return fail("Pick who to net out with.");
    const aOwed = rows(sql, "SELECT * FROM charges WHERE creditor_id = ? AND debtor_id = ? AND status = 'open' ORDER BY created_at", a, b);
    const bOwed = rows(sql, "SELECT * FROM charges WHERE creditor_id = ? AND debtor_id = ? AND status = 'open' ORDER BY created_at", b, a);
    if (!aOwed.length || !bOwed.length) return fail("You don't owe each other anything to net out.", 409);
    const aTotal = aOwed.reduce((t, c) => t + c.amount_cents, 0);
    const bTotal = bOwed.reduce((t, c) => t + c.amount_cents, 0);
    const now = Date.now();
    for (const c of [...aOwed, ...bOwed]) {
      sql.exec("UPDATE charges SET status = 'paid', paid_at = ?, netted = 1 WHERE id = ?", now, c.id);
    }
    const diff = aTotal - bTotal;
    let left = null;
    if (diff !== 0) {
      const creditor = diff > 0 ? a : b;
      const debtor = diff > 0 ? b : a;
      const notes = [...new Set([...aOwed, ...bOwed].map((c) => c.note).filter(Boolean))];
      let note = "Netted out" + (notes.length ? ": " + notes.join(", ") : "");
      if (note.length > 80) note = note.slice(0, 79) + "…";
      sql.exec(
        "INSERT INTO charges (creditor_id, debtor_id, amount_cents, note, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)",
        creditor, debtor, Math.abs(diff), note, now
      );
      left = { creditorId: creditor, debtorId: debtor, amountCents: Math.abs(diff) };
    }
    return json({ ok: true, left });
  }

  m = path.match(/^\/charges\/(\d+)\/(claim|confirm|reject|cancel)$/);
  if (method === "POST" && m) {
    const id = Number(m[1]);
    const action = m[2];
    const charge = first(sql, "SELECT * FROM charges WHERE id = ?", id);
    if (!charge) return fail("That charge doesn't exist anymore.", 404);
    const { actorId } = await readBody(request);
    const actor = Number(actorId);
    const now = Date.now();

    if (action === "claim") {
      // The person who owes says "I paid".
      if (actor !== charge.debtor_id) return fail("Only the person who owes can mark this as paid.", 403);
      if (charge.status !== "open") return fail("This charge is already marked.", 409);
      sql.exec("UPDATE charges SET status = 'claimed', claimed_at = ? WHERE id = ?", now, id);
    } else if (action === "confirm") {
      // The person who is owed confirms the money arrived.
      if (actor !== charge.creditor_id) return fail("Only the person who's owed can confirm this.", 403);
      if (charge.status === "paid") return fail("This charge is already paid.", 409);
      sql.exec("UPDATE charges SET status = 'paid', paid_at = ? WHERE id = ?", now, id);
    } else if (action === "reject") {
      // The person who is owed says "I haven't gotten it yet".
      if (actor !== charge.creditor_id) return fail("Only the person who's owed can do that.", 403);
      if (charge.status !== "claimed") return fail("This charge isn't waiting for confirmation.", 409);
      sql.exec("UPDATE charges SET status = 'open', claimed_at = NULL WHERE id = ?", id);
    } else if (action === "cancel") {
      // The person who is owed deletes a charge (made by mistake, forgiven, etc.).
      if (actor !== charge.creditor_id) return fail("Only the person who made this charge can delete it.", 403);
      if (charge.status === "paid") return fail("Paid charges can't be deleted.", 409);
      sql.exec("DELETE FROM charges WHERE id = ?", id);
    }
    return json({ ok: true });
  }

  return fail("Not found.", 404);
}

// ---------- owner page ----------

async function handleOwner(request, sql, method, path) {
  if (method === "GET" && path === "/owner/state") {
    const people = rows(sql, "SELECT * FROM people ORDER BY name COLLATE NOCASE").map(personRow);
    const charges = rows(sql, "SELECT * FROM charges WHERE status != 'paid' ORDER BY created_at DESC").map(chargeRow);
    const paidCount = first(sql, "SELECT COUNT(*) AS n FROM charges WHERE status = 'paid'").n;
    const devices = first(sql, "SELECT COUNT(*) AS n FROM sessions").n;
    return json({ people, charges, season: currentSeason(sql), paidCount, devices });
  }

  if (method === "POST" && path === "/owner/season") {
    const { season } = await readBody(request);
    if (!SEASON_CHOICES.includes(season)) return fail("Pick a season.");
    setMeta(sql, "season", season);
    return json({ season });
  }

  if (method === "POST" && path === "/owner/passcode") {
    const { passcode, signOutEveryone } = await readBody(request);
    if (!goodPasscode(passcode)) return fail("Pick a group passcode with at least 6 characters.");
    if (await checkSecret(sql, passcode, "owner_hash", "owner_salt")) {
      return fail("The group passcode should be different from your owner password.");
    }
    await setSecret(sql, passcode, "pass_hash", "pass_salt");
    if (signOutEveryone) sql.exec("DELETE FROM sessions");
    return json({ ok: true });
  }

  if (method === "POST" && path === "/owner/password") {
    const { password } = await readBody(request);
    if (!goodOwnerPassword(password)) return fail("Pick an owner password with at least 8 characters.");
    if (await checkSecret(sql, password, "pass_hash", "pass_salt")) {
      return fail("Your owner password should be different from the group passcode.");
    }
    await setSecret(sql, password, "owner_hash", "owner_salt");
    sql.exec("DELETE FROM owner_sessions WHERE token != ?", bearer(request));
    return json({ ok: true });
  }

  if (method === "POST" && path === "/owner/sign-out-everyone") {
    sql.exec("DELETE FROM sessions");
    return json({ ok: true });
  }

  let m = path.match(/^\/owner\/people\/(\d+)$/);
  if (m && method === "PUT") {
    const id = Number(m[1]);
    const existing = first(sql, "SELECT * FROM people WHERE id = ?", id);
    if (!existing) return fail("That person isn't in the group.", 404);
    const body = await readBody(request);
    const name = cleanName(body.name);
    const venmo = cleanVenmo(body.venmo);
    const phone = cleanPhone(body.phone);
    if (!name) return fail("Enter a name (up to 40 characters).");
    if (venmo === null) return fail("Venmo usernames can only have letters, numbers, - and _.");
    if (phone === null) return fail("That phone number doesn't look right.");
    if (first(sql, "SELECT id FROM people WHERE name = ? COLLATE NOCASE AND id != ?", name, id)) {
      return fail(`${name} is already in the group.`, 409);
    }
    sql.exec("UPDATE people SET name = ?, venmo = ?, phone = ? WHERE id = ?", name, venmo, phone, id);
    return json({ ok: true });
  }
  if (m && method === "DELETE") {
    // Removes the person and any unpaid charges to or from them. Paid history stays.
    const id = Number(m[1]);
    if (!first(sql, "SELECT id FROM people WHERE id = ?", id)) return fail("That person isn't in the group.", 404);
    sql.exec("DELETE FROM charges WHERE (creditor_id = ? OR debtor_id = ?) AND status != 'paid'", id, id);
    sql.exec("DELETE FROM pay_links WHERE creditor_id = ? OR debtor_id = ?", id, id);
    sql.exec("DELETE FROM people WHERE id = ?", id);
    return json({ ok: true });
  }

  m = path.match(/^\/owner\/charges\/(\d+)$/);
  if (m && method === "DELETE") {
    sql.exec("DELETE FROM charges WHERE id = ?", Number(m[1]));
    return json({ ok: true });
  }

  return fail("Not found.", 404);
}
