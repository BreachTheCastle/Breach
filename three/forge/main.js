/* The Forge: the character maker's screen.

   Address: ?key=<id>&name=<name>.  The recipe is read from and written to
   localStorage "bh-forge:<key>" as { recipe, picture }; with no key it is
   "bh-forge:last".  Done also posts { type: "bh-forge-done", key, recipe,
   picture } to the page that opened this one, when it is of the same site.
   For checks: ?tab=<id>  ?q=low|medium|high|ultra  ?gl  ?mood=<id>

   window.__forge = { recipe(), set(recipe), ready, surprise(), app }
     ready and set() are promises.  window.__ready is set once it is drawn. */

import { createStage, FRAMES } from "./stage.js";
import { createThumbs } from "./thumbs.js";
import { TABS } from "./tabs.js";
import { h, icon } from "./controls.js";
import { FIRST, surprise } from "./looks.js";
import { checkRecipe } from "../engine/figure.js";
import { createLoading } from "../engine/loading.js";
import { STEPS } from "../engine/quality.js";

const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const KEY = (Q.get("key") || "").slice(0, 120), STORE = "bh-forge:" + (KEY || "last"), VIEW = "bh-forge-view";
const NAME = (Q.get("name") || "").trim().slice(0, 60);
const copy = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

let told = 0;
function toast(text, long) {
  const t = $("toast");
  t.textContent = text; t.classList.add("on");
  clearTimeout(told);
  told = setTimeout(() => t.classList.remove("on"), long ? 6000 : 2600);
}

async function main() {
  $("name").textContent = NAME || "New figure";
  document.title = (NAME ? NAME + ", " : "") + "the Forge";
  document.querySelectorAll("[data-icon]").forEach(b => b.prepend(icon(b.dataset.icon)));

  const loading = createLoading($("stage"), "Lighting the forge");
  const mine = read(VIEW) || {}, quality = STEPS.includes(Q.get("q")) ? Q.get("q") : STEPS.includes(mine.quality) ? mine.quality : "auto";
  const times = window.__times = {}, mark = k => { times[k] = Math.round(performance.now()); };
  mark("page");
  const stage = await createStage($("view"), { gl: Q.has("gl"), quality, mood: Q.get("mood") || mine.mood, touched: () => $("tip").classList.add("gone") });
  stage.loader.state.onProgress = p => loading.progress(p * 0.92, "Shaping the figure");

  /* ---- the recipe ---- */
  const saved = read(STORE);
  stage.cat = await stage.loader.catalog();
  const start = checkRecipe(saved && saved.recipe ? saved.recipe : FIRST, stage.cat);
  mark("engine");
  await stage.load(start);
  mark("figure");
  if (!saved || !saved.recipe) start.pose = { clip: stage.P.ready(stage.gear(start)), at: 0 };

  const app = {
    stage, cat: stage.cat, recipe: start, tab: null, frame: "whole", pixels: 2048, gearPlace: "r",
    past: [JSON.stringify(start)], at: 0,
  };
  const thumbs = createThumbs(stage);
  app.pic = (kind, id, body) => thumbs.get(kind, id, body || app.recipe.body);

  /* ---- showing it ---- */
  let wait = 0, asked = 0;
  const busy = on => $("busy").classList.toggle("on", on);
  function show(r) {
    const n = ++asked;
    const slow = setTimeout(() => { if (n === asked) busy(true); }, 350);
    return stage.apply(r).catch(e => { console.error(e); toast("That could not be loaded. Check the connection and try again.", true); })
      .finally(() => { clearTimeout(slow); if (n === asked) busy(false); });
  }
  /* a dragged slider changes the figure once a frame at most */
  function showSoon() { if (!wait) wait = requestAnimationFrame(() => { wait = 0; show(app.recipe); }); }
  function sync() {
    if (app.controls) {
      if (app.made !== app.tab.again(app)) return remake();
      app.controls.forEach(c => c.sync());
    }
    $("undo").toggleAttribute("disabled", app.at === 0);
    $("redo").toggleAttribute("disabled", app.at >= app.past.length - 1);
  }

  /* The one way anything changes.  fn alters a copy of the recipe.  done:
     true makes it a step for Undo; changes of one kind that follow each other
     quickly (an arrow key held down) are one step.  how: "draw" or "stow". */
  let lastTag = "", lastAt = 0;
  app.set = (fn, done, tag, how) => {
    const was = app.recipe, next = copy(was);
    fn(next);
    const r = checkRecipe(next, app.cat);
    /* a pose nobody chose follows what is in the hands */
    if (!same(r.hold, was.hold) && was.pose.clip === stage.P.ready(stage.gear(was)) && same(r.pose, was.pose)) r.pose = { clip: stage.P.ready(stage.gear(r)), at: 0 };
    app.recipe = r;
    if (done) {
      const now = JSON.stringify(r), t = performance.now();
      if (now !== app.past[app.at]) {
        const join = tag && tag === lastTag && t - lastAt < 700;
        app.past.length = app.at + 1;
        if (join && app.at > 0) app.past[app.at] = now; else { app.past.push(now); if (app.past.length > 200) app.past.shift(); app.at = app.past.length - 1; }
      }
      lastTag = tag || ""; lastAt = t;
    }
    if (how && !stage.held) {
      const a = stage.A.act(how, how === "stow" && !r.hold.r ? { hand: "l" } : {});
      Promise.race([a.hit, new Promise(ok => setTimeout(ok, 1500))]).then(() => show(app.recipe));
    } else if (done) show(r); else showSoon();
    sync();
  };
  const step = d => {
    const to = app.at + d;
    if (to < 0 || to >= app.past.length) return;
    app.at = to; lastTag = "";
    app.recipe = JSON.parse(app.past[to]);
    show(app.recipe); sync();
  };
  const whole = (recipe, words) => {
    const r = checkRecipe(recipe, app.cat);
    if (!recipe.pose || recipe.pose.clip === "Idle_Loop") r.pose = { clip: stage.P.ready(stage.gear(r)), at: 0 };
    app.recipe = r;
    const now = JSON.stringify(r);
    if (now !== app.past[app.at]) { app.past.length = app.at + 1; app.past.push(now); app.at = app.past.length - 1; }
    lastTag = "";
    sync();
    if (words) toast(words);
    return show(r);
  };

  /* ---- things the tabs ask for ---- */
  const keep = () => write(VIEW, { mood: stage.mood, quality: app.fixedQuality || mine.quality });
  app.mood = id => { stage.setMood(id); keep(); };
  app.quality = q => { app.fixedQuality = q; stage.E.setQuality(q); keep(); };
  app.facing = side => { stage.home(); if (side === "back") stage.yaw += Math.PI - 0.7; };
  app.still = on => { stage.hold(on ? app.recipe.pose : null); if (app.controls && on !== app.wasStill) { app.wasStill = on; app.controls.forEach(c => c.sync()); } };
  app.setFrame = f => { app.frame = f; stage.setFrame(f); };

  /* which entry of ACTS the pose came from: known when it was clicked, else looked for */
  const actOf = new Map();
  let turn = 0;
  app.poseName = () => {
    const c = app.recipe.pose.clip;
    return c === stage.P.ready(stage.gear(app.recipe)) ? "" : actOf.get(c) || "";
  };
  async function findAct() {
    const { ACTS } = await import("../engine/acts.js");
    for (const g of ACTS) for (const a of g.list) {
      if (!app.tab || app.tab.id !== "moves" || app.poseName() || app.recipe.pose.clip === stage.P.ready(stage.gear(app.recipe))) return;
      const m = stage.P.momentOf(a, stage.gear(app.recipe));
      if (m && !actOf.has(m.clip)) actOf.set(m.clip, a.id);
      if (stage.held) stage.hold(stage.held);
      if (m && m.clip === app.recipe.pose.clip) return sync();
      await new Promise(r => setTimeout(r, 15));
    }
  }
  app.play = async act => {
    const me = ++turn, A = stage.A, m = stage.P.momentOf(act, stage.gear(app.recipe));
    stage.hold(null); app.wasStill = false;
    if (m) { actOf.set(m.clip, act.id); app.set(r => { r.pose = m; }, true, "pose"); }
    A.move(0);
    if (act.id === "rise") A.stance("down", { now: true });
    else if (A.stanceNow !== "stand") {
      const t = A.stance("stand");
      await new Promise(r => setTimeout(r, t * 1000 + 40));
      if (me !== turn) return;
    }
    stage.play(act);
  };

  const cover = from => {
    const c = $("cover");
    if (!from) { c.classList.remove("on"); thumbs.paused = false; return; }
    thumbs.paused = true;
    c.width = from.width; c.height = from.height;
    c.getContext("2d").drawImage(from, 0, 0);
    c.classList.add("on");
  };
  const file = () => (NAME || "figure").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "figure";
  app.takePicture = (frame, size) => stage.picture(frame, size, cover);
  app.savePicture = async () => {
    const pic = await app.takePicture(app.frame, app.pixels), blob = await new Promise(ok => pic.toBlob(ok, "image/png"));
    if (!blob) throw new Error("no picture came back");
    const name = file() + "-" + app.frame + "-" + app.pixels + ".png", url = URL.createObjectURL(blob), a = h("a", { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    return name;
  };

  /* ---- tabs ---- */
  const strip = $("tabs"), panel = $("panel"), tabs = TABS.filter(t => !t.when || t.when(app.cat));
  const wide = matchMedia("(min-width: 900px), (min-aspect-ratio: 1/1)");
  const side = () => strip.setAttribute("aria-orientation", wide.matches ? "vertical" : "horizontal");
  wide.addEventListener("change", side); side();
  tabs.forEach(t => {
    t.el = h("button.tab", { role: "tab", id: "tab-" + t.id, "aria-controls": "panel", onclick: () => open(t) }, t.label);
    strip.append(t.el);
  });
  strip.addEventListener("keydown", e => {
    const i = tabs.indexOf(app.tab), to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const t = tabs[(to + tabs.length) % tabs.length];
    open(t); t.el.focus();
  });
  function fillPanel() {
    panel.replaceChildren(h("h2", app.tab.label));
    app.controls = app.tab.make(app, panel);
    app.made = app.tab.again(app);
    app.controls.forEach(c => c.sync());
  }
  function remake(focus) {
    const y = panel.scrollTop;
    fillPanel();
    panel.scrollTop = y;
    if (focus) { const el = panel.querySelector(focus); if (el) el.focus(); }
    sync();
  }
  app.remake = remake;
  function open(t) {
    if (app.tab === t) return;
    const was = app.tab;
    app.tab = t;
    tabs.forEach(x => { const on = x === t; x.el.setAttribute("aria-selected", String(on)); x.el.tabIndex = on ? 0 : -1; });
    panel.setAttribute("aria-labelledby", "tab-" + t.id);
    t.el.scrollIntoView({ block: "nearest", inline: "center" });
    if (was) { turn++; stage.settle(); if (was.id === "gear") app.facing("front"); }
    app.gearPlace = "r";
    app.wasStill = t.id === "picture";
    stage.hold(app.wasStill ? app.recipe.pose : null);
    stage.setFrame(t.id === "picture" ? app.frame : null);
    $("stage").classList.toggle("framing", t.id === "picture");
    stage.setView(t.view);
    fillPanel();
    panel.scrollTop = 0;
    sync();
    if (t.id === "moves") setTimeout(findAct, 300);
  }
  /* drawing the small pictures and loading things must not count as a slow
     machine, or the engine would lower the quality for it */
  stage.E.updaters.add(() => { if (!thumbs.idle || $("busy").classList.contains("on") || performance.now() < calmTill) { stage.E.ms = Math.min(stage.E.ms, 20); if (!thumbs.idle) calmTill = performance.now() + 1500; } });
  let boxWas = "", calmTill = performance.now() + 9000;
  stage.onFrame = b => {
    const k = Math.round(b.w) + "x" + Math.round(b.h);
    if (k === boxWas) return;
    boxWas = k;
    $("frame").style.width = b.w + "px"; $("frame").style.height = b.h + "px";
  };
  const hold = stage.hold;
  /* a held figure always holds the pose of the recipe as it is now */
  stage.hold = p => hold(p ? app.recipe.pose : null);

  /* ---- the top bar and the stage's own buttons ---- */
  $("undo").onclick = () => step(-1);
  $("redo").onclick = () => step(1);
  app.surprise = () => whole(surprise(app.cat, app.recipe));
  $("surprise").onclick = () => app.surprise();
  $("over").onclick = () => whole(FIRST, "Started over. Undo brings your figure back.");
  const pressed = (id, fn) => { $(id).onclick = () => { fn(); $("tip").classList.add("gone"); }; };
  pressed("left", () => stage.turnBy(-Math.PI / 6)); pressed("right", () => stage.turnBy(Math.PI / 6));
  pressed("closer", () => stage.zoomBy(0.8)); pressed("further", () => stage.zoomBy(1.25));
  pressed("home", () => { stage.setView("whole"); stage.home(); });
  $("view").addEventListener("keydown", e => {
    const f = { ArrowLeft: () => stage.turnBy(-0.2), ArrowRight: () => stage.turnBy(0.2), ArrowUp: () => stage.tiltBy(0.08), ArrowDown: () => stage.tiltBy(-0.08), "+": () => stage.zoomBy(0.87), "=": () => stage.zoomBy(0.87), "-": () => stage.zoomBy(1.15), Home: () => stage.home() }[e.key];
    if (!f || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); f(); $("tip").classList.add("gone");
  });
  document.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target.matches && e.target.matches("input"))) return;
    const k = e.key.toLowerCase();
    if (k === "z") { e.preventDefault(); step(e.shiftKey ? 1 : -1); }
    else if (k === "y") { e.preventDefault(); step(1); }
  });

  /* ---- Done ---- */
  let saving = false;
  app.done = async () => {
    if (saving) return;
    saving = true; $("done").setAttribute("aria-disabled", "true");
    try {
      const recipe = copy(app.recipe), big = await app.takePicture("token", 512), small = h("canvas", { width: 256, height: 256 }), g = small.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(big, 0, 0, 256, 256);
      const picture = small.toDataURL("image/png");
      const kept = write(STORE, { recipe, picture });
      for (const w of new Set([window.opener, window.parent])) {
        if (!w || w === window) continue;
        try { if (w.location.origin === location.origin) w.postMessage({ type: "bh-forge-done", key: KEY, recipe, picture }, location.origin); } catch (e) { /* another site's page: it is told nothing */ }
      }
      if (kept) toast("Saved"); else toast("This browser would not keep the figure. Free some space and press Done again.", true);
      return kept;
    } catch (e) {
      console.error(e);
      toast("The figure could not be saved. Please press Done again.", true);
      return false;
    } finally { saving = false; $("done").removeAttribute("aria-disabled"); }
  };
  $("done").onclick = app.done;

  /* ---- raise the curtain ---- */
  open(tabs.find(t => t.id === Q.get("tab")) || tabs[0]);
  stage.setView(app.tab.view, true);
  sync();
  stage.E.rebuild();
  times.passes = await stage.warm();
  mark("warm");
  stage.E.start();
  window.__forge = {
    app, recipe: () => copy(app.recipe), set: r => whole(copy(r)), surprise: app.surprise, done: app.done,
    open: id => open(tabs.find(t => t.id === id)), tabs: tabs.map(t => t.id), get thumbsIdle() { return thumbs.idle; },
    ready: new Promise(ok => {
      const look = () => {
        if (stage.E.frames < 10) return requestAnimationFrame(look);
        mark("drawn");
        loading.done();
        document.body.classList.add("lit");
        thumbs.paused = false;
        stage.loader.tidy();
        setTimeout(() => {
          window.__ready = { backend: stage.E.backend, quality: stage.E.quality.name, tabs: tabs.map(t => t.id), times };
          ok(true);
        }, 700);
      };
      look();
    }),
  };
  return loading;
}

main().catch(err => {
  console.error(err);
  window.__err = String((err && err.stack) || err);
  const note = document.querySelector(".bh3d-loading i");
  if (note) note.textContent = "The Forge could not open here. Your browser may be too old for 3D pictures, or the connection dropped. Load the page again to retry.";
});
