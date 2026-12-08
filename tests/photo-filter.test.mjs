import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { albumApi } from "../album/api.js";

test("hosts can list only unpublished or only published photos", async () => {
  const sql = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) sql.exec(readFileSync(new URL(f, dir), "utf8"));
  const prep = (q, args = []) => { const st = sql.prepare(q); return { bind: (...a) => prep(q, a), first: async () => st.get(...args), all: async () => ({ results: st.all(...args) }), run: async () => st.run(...args) }; };
  const env = { DB: { prepare: prep, batch: async (a) => { for (const s of a) await s.run(); } }, SITES_OWNER_EMAIL: "host@example.test", GUEST_WEB_ORIGIN: "https://guest.example" };
  for (let i = 0; i < 5; i++)
    sql.prepare("INSERT INTO photos(id,name,mime,bytes,created,published) VALUES(?,?,?,?,?,?)").run("p" + i, "_RAJ000" + i + ".JPG", "image/jpeg", 1, i, i % 2);
  const admin = { "oai-authenticated-user-id": "h", "oai-authenticated-user-email": env.SITES_OWNER_EMAIL };
  const list = async (q) => (await (await albumApi(new Request("https://album.example/api/host/photos?offset=0" + q, { headers: admin }), env, { waitUntil() {} })).json());
  const all = await list(""), drafts = await list("&show=drafts"), published = await list("&show=published");
  assert.equal(all.items.length, 5);
  assert.deepEqual(drafts.items.map((p) => p.id), ["p4", "p2", "p0"]);
  assert.deepEqual(published.items.map((p) => p.id), ["p3", "p1"]);
  assert.equal(drafts.total, 5); assert.equal(drafts.published, 2);
  assert.equal((await list("&show=nonsense")).items.length, 5);
  sql.close();
});
