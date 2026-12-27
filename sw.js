/* Keeps a whole copy of Brightheart on the device, so the installed app opens fast and works without internet.
   It only starts for people who open app.html (the "Get the app" page and the app itself).

   How it stays current, with nothing to do at release time:
   - The page itself always comes from the website when there is internet, so a new version shows at once.
   - Every time the page opens or checks version.json, sync() compares the list of published files with the copy and
     fetches only the ones that changed. The new copy takes over only when every file has arrived and been checked.
   - The 3D map's folder, three/, is big. A device gets it only after it has used the 3D map or the character maker once. */
const HOME = new URL("./", self.location.href), LOCAL = HOME.hostname === "localhost";
const LIST = LOCAL ? HOME.href + "__tree.json" : `https://api.github.com/repos/${HOME.hostname.split(".")[0]}/${HOME.pathname.split("/")[1]}/git/trees/main?recursive=1`;
const FILES = "bh-files", SEEN = "bh-seen", STATE = HOME.href + "__copy";
const SKIP = p => p.startsWith("second-edition/") || p.endsWith(".md") || p.split("/").some(x => x.startsWith("."));
const BIG = p => p.startsWith("three/");
const blobUrl = sha => HOME.href + "__blob/" + sha;
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", json: "application/json", css: "text/css; charset=utf-8", wasm: "application/wasm", webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", glb: "model/gltf-binary" };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

/* ---------- the copy: { build, page, map: { path: sha }, checked, big, bigIn } ; page = build of the page last opened, big = this device uses three/, bigIn = the copy has it ---------- */
let state = null;
async function getState() { if (!state) { const r = await (await caches.open(FILES)).match(STATE); state = r ? await r.json() : { build: 0, page: 0, map: null, checked: 0 }; } return state; }
async function setState(change) { state = { ...await getState(), ...change }; await (await caches.open(FILES)).put(STATE, new Response(JSON.stringify(state))); }
async function fromCopy(path) { const sha = (await getState()).map?.[path]; return sha ? (await caches.open(FILES)).match(blobUrl(sha)) : undefined; }

const tell = async msg => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); };
const fresh = url => fetch(url, { cache: "no-cache" });
/** The same fingerprint Git gives a file, so a half-published or damaged file is never kept. */
async function fingerprint(buf) {
  const head = new TextEncoder().encode(`blob ${buf.byteLength}\0`), all = new Uint8Array(head.length + buf.byteLength);
  all.set(head); all.set(new Uint8Array(buf), head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map(b => b.toString(16).padStart(2, "0")).join("");
}

let running = null;
const sync = force => running = running || doSync(force).catch(e => ({ ok: false, why: String(e?.message || e) })).then(async r => { running = null; await tell({ bh: "copy", ...r }); return r; });
async function doSync(force) {
  const s = await getState(), big = !!s.big, live = +(await (await fetch(HOME.href + "version.json?t=" + Date.now(), { cache: "no-store" })).json()).build;
  if (s.map && s.build === live && big === !!s.bigIn && !force && Date.now() - s.checked < 3600e3) return { ok: true, build: s.build };
  const list = await fetch(LIST, { cache: "no-store" });
  if (!list.ok) throw new Error("list " + list.status);
  const map = {}, size = {};
  for (const f of (await list.json()).tree) if (f.type === "blob" && !SKIP(f.path) && (big || !BIG(f.path))) { map[f.path] = f.sha; size[f.sha] = f.size || 0; }
  const cache = await caches.open(FILES), need = {};
  for (const [path, sha] of Object.entries(map)) if (!need[sha] && !await cache.match(blobUrl(sha))) need[sha] = path;
  const todo = Object.entries(need), total = todo.reduce((n, [sha]) => n + size[sha], 0); let done = 0;
  if (todo.length) await tell({ bh: "progress", done, total });
  const worker = async () => {
    for (let x; (x = todo.shift());) {
      const [sha, path] = x, r = await fresh(HOME.href + path.split("/").map(encodeURIComponent).join("/"));
      if (!r.ok) throw new Error(path + " " + r.status);
      const buf = await r.arrayBuffer();
      if (await fingerprint(buf) !== sha) throw new Error(path + " is still being published");
      await cache.put(blobUrl(sha), new Response(buf, { headers: { "Content-Type": TYPES[path.split(".").pop()] || r.headers.get("Content-Type") || "application/octet-stream", "Content-Length": buf.byteLength } }));
      done += size[sha]; await tell({ bh: "progress", done, total });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const build = +(await (await cache.match(blobUrl(map["version.json"]))).json()).build;
  await setState({ build, map, checked: Date.now(), bigIn: big });
  const keep = new Set([STATE, ...Object.values(map).map(blobUrl)]);
  for (const k of await cache.keys()) if (!keep.has(k.url)) await cache.delete(k);
  return { ok: true, build };
}

/* ---------- answering the page ---------- */
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("slow")), ms))]);
const NOTHING = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Brightheart</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#0b1026;color:#f4ead3;font:18px Georgia,serif"><p>Brightheart needs the internet the first time it opens.</p><p><button onclick="location.reload()" style="font:inherit;padding:10px 24px;border-radius:8px;border:1px solid #c9a24a;background:#c9a24a;color:#1a1408">Try again</button></p>`;

async function page(path, request) {
  const copy = await fromCopy(path);
  try {
    const net = fetch(HOME.href + (path === "index.html" ? "" : path), { cache: request.cache === "reload" ? "reload" : "no-cache" });
    const r = await (copy ? limit(net, 6000) : net);
    if (!r.ok) throw new Error("page " + r.status);
    if (path === "index.html" && request.mode === "navigate") {
      const text = await (copy ? limit(r.text(), 15000) : r.text());
      await setState({ page: +(/name="bh-build" content="(\d+)"/.exec(text)?.[1] || 0) });
      return new Response(text, { headers: { "Content-Type": TYPES.html } });
    }
    return r;
  } catch (e) {
    if (copy) { if (path === "index.html" && request.mode === "navigate") await setState({ page: (await getState()).build }); return copy; }
    if (request.mode === "navigate") return new Response(NOTHING, { headers: { "Content-Type": TYPES.html } });
    throw e;
  }
}
async function file(path, url, request) {
  if (BIG(path) && !(await getState()).big) await setState({ big: true });   // the next check for a new version fetches the rest
  const s = await getState(), v = +url.searchParams.get("v") || s.page, copy = await fromCopy(path);
  // The copy belongs to one version. A page from another version gets its files from the website.
  if (copy && v === s.build) return part(copy, request);
  try { const r = await fetch(request, { cache: "no-cache" }); if (r.ok || !copy) return r; } catch (e) { if (!copy) throw e; }
  return part(copy, request);
}
/** Safari asks for sounds in pieces. */
async function part(r, request) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") || ""); if (!m) return r;
  const b = await r.blob(), from = +m[1], to = Math.min(m[2] ? +m[2] : b.size - 1, b.size - 1);
  if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${b.size}` } });
  return new Response(b.slice(from, to + 1), { status: 206, headers: { "Content-Type": r.headers.get("Content-Type"), "Content-Range": `bytes ${from}-${to}/${b.size}`, "Content-Length": to - from + 1, "Accept-Ranges": "bytes" } });
}
async function version(e) {
  try { const r = await fetch(e.request); const { build } = await r.clone().json(); const s = await getState(); if (+build !== s.build || !!s.big !== !!s.bigIn) e.waitUntil(sync()); return r; }
  catch (x) { const copy = await fromCopy("version.json"); if (copy) return copy; throw x; }
}
async function font(e) {
  const cache = await caches.open(SEEN), old = await cache.match(e.request.url);
  const net = fetch(e.request).then(async r => { if (r.ok || r.type === "opaque") await cache.put(e.request.url, r.clone()); return r; });
  if (!old) return net;
  e.waitUntil(net.catch(() => {})); return old;
}

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") { e.respondWith(font(e)); return; }
  if (url.origin !== HOME.origin || !url.pathname.startsWith(HOME.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(HOME.pathname.length)) || "index.html";
  if (path.startsWith("__") || SKIP(path)) return;
  if (path === "version.json") { e.respondWith(version(e)); return; }
  if (path === "index.html" || path === "app.html") {
    const answer = page(path, e.request); e.respondWith(answer);
    if (e.request.mode === "navigate" && path === "index.html") e.waitUntil(answer.then(() => sync(), () => {}));
    return;
  }
  e.respondWith(file(path, url, e.request));
});
self.addEventListener("message", e => {
  if (e.data?.bh === "sync") e.waitUntil(sync());
  if (e.data?.bh === "have") e.waitUntil(getState().then(s => e.source?.postMessage({ bh: "have", build: s.map ? s.build : 0 })));
});
