// A very small app to prove a deploy on thunderbase: it answers on PORT, says which settings it was given
// (names only, never values) and asks its own Postgres database for the time.
import { createServer } from "node:http";
import postgres from "postgres";

const port = Number(process.env.PORT || 8080);
// thunderbase gives every app DATABASE_URL. Its database server uses a certificate of its own.
const sql = process.env.DATABASE_URL ? postgres(process.env.DATABASE_URL, { ssl: { rejectUnauthorized: false }, max: 2, idle_timeout: 20, connect_timeout: 10 }) : null;
const NAMES = ["PORT", "DATABASE_URL", "THUNDERBASE_URL", "THUNDERBASE_PUBLIC_KEY", "GREETING"];

async function status() {
  const env = Object.fromEntries(NAMES.map((n) => [n, process.env[n] ? "set" : "missing"]));
  let database = { ok: false, error: "DATABASE_URL is not set" };
  if (sql) {
    try {
      const [row] = await sql`select now() as time, current_database() as name, (select count(*)::int from information_schema.tables where table_schema = 'public') as tables`;
      database = { ok: true, name: row.name, time: row.time, tables: row.tables };
    } catch (e) { database = { ok: false, error: String(e.message || e).slice(0, 200) }; }
  }
  return { app: "thunderbase-hello", commit: process.env.COMMIT_SHA || "unknown", greeting: process.env.GREETING || "(GREETING is not set)", env, database };
}

createServer(async (req, res) => {
  if (req.url === "/healthz") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  const s = await status();
  if (req.url === "/status.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(s, null, 2)); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>thunderbase-hello</title>
<body style="font:16px system-ui;background:#0a0a0a;color:#ededed;max-width:640px;margin:60px auto;padding:0 20px">
<h1>${s.greeting === "(GREETING is not set)" ? "Hello from thunderbase" : s.greeting.replace(/[<>&]/g, "")}</h1>
<p>Second version. Deployed from Git. Commit <code>${s.commit.slice(0, 7)}</code>.</p>
<p>Database: ${s.database.ok ? `connected to <code>${s.database.name}</code>, ${s.database.tables} tables` : "not connected"}</p>
<p><a style="color:#fdb602" href="/status.json">status.json</a></p></body>`);
}).listen(port, "0.0.0.0", () => console.log(`listening on ${port}`));
