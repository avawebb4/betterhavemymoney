// All of the app's server logic: the group passcode, people and charges.
// It runs inside one Durable Object ("the group"), which keeps everything in
// a small SQLite database so every friend sees the same list.

const enc = new TextEncoder();
const MAX_CENTS = 1_000_000; // $10,000 cap per charge, to catch typos
const SESSION_DAYS = 180;

export function initSchema(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    venmo TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`);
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
function toCents(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  if (cents <= 0 || cents > MAX_CENTS) return null;
  return cents;
}

function personRow(p) {
  return { id: p.id, name: p.name, venmo: p.venmo, phone: p.phone };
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
  };
}

async function readBody(request) {
  try {
    return (await request.json()) ?? {};
  } catch {
    return {};
  }
}

function newSession(sql) {
  const token = randomHex(24);
  sql.exec("INSERT INTO sessions (token, created_at) VALUES (?, ?)", token, Date.now());
  return token;
}

function isLoggedIn(sql, request) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return false;
  const row = first(sql, "SELECT created_at FROM sessions WHERE token = ?", token);
  if (!row) return false;
  return Date.now() - row.created_at < SESSION_DAYS * 86400000;
}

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
    return json({ setup: getMeta(sql, "pass_hash") !== null });
  }

  if (method === "POST" && path === "/setup") {
    if (getMeta(sql, "pass_hash") !== null) return fail("This group already has a passcode.", 409);
    const { passcode } = await readBody(request);
    if (typeof passcode !== "string" || passcode.length < 6 || passcode.length > 100) {
      return fail("Pick a passcode with at least 6 characters.");
    }
    const salt = randomHex(16);
    setMeta(sql, "pass_salt", salt);
    setMeta(sql, "pass_hash", await hashPasscode(passcode, salt));
    return json({ token: newSession(sql) });
  }

  if (method === "POST" && path === "/login") {
    const hash = getMeta(sql, "pass_hash");
    if (hash === null) return fail("The group isn't set up yet.", 409);
    if (tooManyFailures(sql)) return fail("Too many wrong tries. Wait 10 minutes and try again.", 429);
    const { passcode } = await readBody(request);
    const attempt = await hashPasscode(String(passcode ?? ""), getMeta(sql, "pass_salt"));
    if (!sameString(attempt, hash)) {
      recordFailure(sql);
      return fail("That passcode isn't right.", 401);
    }
    return json({ token: newSession(sql) });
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
    return json({ people, charges });
  }

  if (method === "POST" && path === "/people") {
    const body = await readBody(request);
    const name = cleanName(body.name);
    const venmo = cleanVenmo(body.venmo);
    const phone = cleanPhone(body.phone);
    if (!name) return fail("Enter a name (up to 40 characters).");
    if (venmo === null) return fail("Venmo usernames can only have letters, numbers, - and _.");
    if (phone === null) return fail("That phone number doesn't look right.");
    if (first(sql, "SELECT id FROM people WHERE name = ? COLLATE NOCASE", name)) {
      return fail(`${name} is already in the group.`, 409);
    }
    sql.exec("INSERT INTO people (name, venmo, phone, created_at) VALUES (?, ?, ?, ?)", name, venmo, phone, Date.now());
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
    if (!name) return fail("Enter a name (up to 40 characters).");
    if (venmo === null) return fail("Venmo usernames can only have letters, numbers, - and _.");
    if (phone === null) return fail("That phone number doesn't look right.");
    const clash = first(sql, "SELECT id FROM people WHERE name = ? COLLATE NOCASE AND id != ?", name, id);
    if (clash) return fail(`${name} is already in the group.`, 409);
    sql.exec("UPDATE people SET name = ?, venmo = ?, phone = ? WHERE id = ?", name, venmo, phone, id);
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
