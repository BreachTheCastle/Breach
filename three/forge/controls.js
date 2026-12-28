/* The Forge's own controls: slider, tiles, toggle, colour picker.  Each gives
   back { el, sync }.  sync() reads the value again, after Undo for instance.

     slider({ label, min, max, step, home, get, put, show, ends })
     tiles({ label, options: [{ id, label, note, pic }], get, put, cols })
     toggle({ label, note, get, put })
     colour({ label, swatches: [{ name, value, show }], get, put, seen, asked })

   put(value, done): done is false while a finger still drags, so a whole drag
   counts as one step for Undo.                                              */

let count = 0;
export const uid = p => p + "-" + (++count);

/* h("div.row", { onclick, "aria-label": ... }, "text", child, ...) */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split("."), el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  if (props && (typeof props !== "object" || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") for (const s in v) el.style.setProperty(s, v[s]);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  if (name === "button" && !el.hasAttribute("type")) el.type = "button";
  return el;
}

const NS = "http://www.w3.org/2000/svg";
const PATHS = {
  undo: "M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-3",
  redo: "M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10h3",
  left: "M12 5a8 8 0 1 0 8 8M12 1v8L7 5z", right: "M12 5a8 8 0 1 1-8 8M12 1v8l5-4z",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14", home: "M4 12a8 8 0 1 0 3-6.2M4 4v5h5",
  dice: "M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01", back: "M5 4v6h6M5.5 10A7.5 7.5 0 1 1 5 14",
};
export function icon(name) {
  const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "icon");
  p.setAttribute("d", PATHS[name] || ""); s.append(p);
  return s;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------------------------------------------------------------- slider */

/* the bare track, also used by the colour mixer */
export function track(o) {
  const min = o.min ?? 0, max = o.max ?? 1, step = o.step ?? 0.01;
  const fill = h("span.fill"), knob = h("span.knob");
  const el = h("div.track", { role: "slider", tabindex: 0, "aria-valuemin": o.ariaMin ?? min, "aria-valuemax": o.ariaMax ?? max, "aria-label": o.label, "aria-labelledby": o.labelledby }, h("span.rail", fill, knob));
  let value = min, dragging = false;
  const show = v => {
    value = v;
    const at = (v - min) / (max - min) * 100, zero = o.home != null ? (o.home - min) / (max - min) * 100 : 0;
    knob.style.left = at + "%";
    fill.style.left = Math.min(at, zero) + "%"; fill.style.width = Math.abs(at - zero) + "%";
    el.setAttribute("aria-valuenow", o.ariaNow ? o.ariaNow(v) : Math.round(v * 1000) / 1000);
    el.setAttribute("aria-valuetext", o.show ? o.show(v) : String(v));
    if (o.onshow) o.onshow(v);
  };
  const put = (v, done) => {
    v = clamp(Math.round(v / step) * step, min, max);
    v = Math.round(v * 1e6) / 1e6;
    if (v !== value || done) { show(v); o.put(v, done); }
  };
  const at = e => { const r = el.firstChild.getBoundingClientRect(); return min + clamp((e.clientX - r.left) / r.width, 0, 1) * (max - min); };
  /* on a phone the first movement decides: along the track sets the value, up and down scrolls the panel */
  el.addEventListener("pointerdown", e => {
    if (e.button) return;
    dragging = true;
    el.setPointerCapture(e.pointerId);
    el.focus({ preventScroll: true });
    if (e.pointerType !== "touch") put(at(e), false);
  });
  el.addEventListener("pointermove", e => { if (dragging) put(near(at(e)), false); });
  el.addEventListener("pointerup", e => { if (dragging) { dragging = false; put(near(at(e)), true); } });
  el.addEventListener("pointercancel", () => { if (dragging) { dragging = false; o.put(value, true); } });
  /* the middle holds on a little, so it is easy to find again */
  const near = v => o.home != null && o.home !== min && Math.abs(v - o.home) < (max - min) * 0.018 ? o.home : v;
  if (o.home != null) el.addEventListener("dblclick", () => put(o.home, true));
  const jump = o.jump ?? (max - min) / 20;
  el.addEventListener("keydown", e => {
    const v = { ArrowLeft: value - jump, ArrowDown: value - jump, ArrowRight: value + jump, ArrowUp: value + jump, PageDown: value - jump * 4, PageUp: value + jump * 4, Home: min, End: max }[e.key];
    if (v == null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    put(v, true);
  });
  return { el, show, get value() { return value; } };
}

export function slider(o) {
  const id = uid("s"), out = h("output.value", { "aria-hidden": "true" });
  const say = o.show || (v => (v > 0 && o.min < 0 ? "+" : "") + Math.round(v * 100));
  const t = track({ ...o, labelledby: id, show: say, onshow: v => { out.textContent = say(v); } });
  const el = h("div.slider", h("div.top", h("span.name", { id }, o.label), out), t.el, o.ends && h("div.ends", { "aria-hidden": "true" }, h("span", o.ends[0]), h("span", o.ends[1])));
  const sync = () => t.show(clamp(o.get(), o.min, o.max));
  sync();
  return { el, sync };
}

/* ----------------------------------------------------------------- tiles */

/* One choice of several.  Arrow keys move through them, as in any set of
   radio buttons.  o.deaf: arrows only move, Enter or Space chooses. */
export function tiles(o) {
  const set = h("div.tiles" + (o.look ? "." + o.look : ""), { role: "radiogroup", "aria-label": o.label, "aria-labelledby": o.labelledby });
  const list = o.options.map(x => {
    const el = h("button.tile", { role: "radio", "data-id": x.id }, x.pic && h("span.pic", { "aria-hidden": "true" }, x.pic), h("span.words", h("span.name", x.label), x.note && h("span.note", x.note)));
    el.addEventListener("click", () => { o.put(x.id, true); sync(); });
    set.append(el);
    return { id: x.id, el };
  });
  set.addEventListener("keydown", e => {
    const i = list.findIndex(x => x.el === document.activeElement);
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault(); e.stopPropagation();
    const next = list[(to + list.length) % list.length];
    next.el.focus();
    if (!o.deaf) { o.put(next.id, true); sync(); }
    else list.forEach(x => { x.el.tabIndex = x === next ? 0 : -1; });
  });
  function sync() {
    const now = o.get();
    let any = false;
    for (const x of list) { const on = x.id === now; any = any || on; x.el.setAttribute("aria-checked", String(on)); x.el.tabIndex = on ? 0 : -1; }
    if (!any && list[0]) list[0].el.tabIndex = 0;
  }
  sync();
  return { el: set, sync };
}

/* ---------------------------------------------------------------- toggle */

export function toggle(o) {
  const el = h("button.toggle", { role: "switch" }, h("span.words", h("span.name", o.label), o.note && h("span.note", o.note)), h("span.lamp", { "aria-hidden": "true" }, h("span.state"), h("span.sw", h("span.dot"))));
  const sync = () => { const on = !!o.get(); el.setAttribute("aria-checked", String(on)); el.querySelector(".state").textContent = on ? (o.on || "On") : (o.off || "Off"); };
  el.addEventListener("click", () => { o.put(!o.get(), true); sync(); });
  sync();
  return { el, sync };
}

/* ---------------------------------------------------------------- colour */

const hex2 = n => Math.round(clamp(n, 0, 1) * 255).toString(16).padStart(2, "0");
export const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
export const hexOf = rgb => "#" + rgb.map(hex2).join("");
export function hsvOf(c) {
  const [r, g, b] = rgbOf(c), most = Math.max(r, g, b), least = Math.min(r, g, b), d = most - least;
  let hue = 0;
  if (d) hue = most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, most ? d / most : 0, most];
}
export function fromHsv(hue, s, v) {
  const f = n => { const k = (n + hue / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return hexOf([f(5), f(3), f(1)]);
}

/* What the recipe holds is not always what one sees (skin is a tint over the
   painted skin): seen(value) gives the colour to show, asked(colour) the value
   that comes nearest to it. */
export function colour(o) {
  const id = uid("c"), seen = o.seen || (x => x), asked = o.asked || (x => x);
  const chip = h("span.chip", { "aria-hidden": "true" }), word = h("span.word");
  const row = h("div.swatches", { role: "radiogroup", "aria-labelledby": id });
  const list = o.swatches.map(s => {
    const show = s.show || seen(s.value), el = h("button.swatch", { role: "radio", "aria-label": s.name, title: s.name, style: { "--c": show } });
    el.addEventListener("click", () => { o.put(s.value, true); sync(); });
    row.append(el);
    return { ...s, value: s.value.toLowerCase(), el };
  });
  row.addEventListener("keydown", e => {
    const i = list.findIndex(x => x.el === document.activeElement);
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (i < 0 || to == null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    const n = list[(to + list.length) % list.length];
    n.el.focus(); o.put(n.value, true); sync();
  });

  /* the mixer, made the first time it is opened */
  const moreId = uid("m"), more = h("button.more", { "aria-expanded": "false", "aria-controls": moreId, "aria-label": "More colours for " + o.label.toLowerCase() }, "More"), box = h("div.mixer", { id: moreId, hidden: true });
  let mix = null, hsv = [0, 0, 0];
  more.addEventListener("click", () => {
    if (!mix) mix = mixer();
    box.hidden = !box.hidden;
    more.setAttribute("aria-expanded", String(!box.hidden));
    more.textContent = box.hidden ? "More" : "Less";
    sync();
  });
  function mixer() {
    const send = done => { const c = fromHsv(...hsv); o.put(asked(c), done); paint(c); sync(true); };
    const line = (label, i, max, show) => {
      const lid = uid("x"), t = track({ min: 0, max, step: max / 100 > 1 ? 1 : 0.01, labelledby: id + " " + lid, show, ariaMax: i ? 100 : 360, ariaNow: v => Math.round(i ? v * 100 : v), jump: i ? 0.02 : 4, put: (v, done) => { hsv[i] = v; send(done); } });
      t.el.classList.add("paint");
      box.append(h("div.mixrow", h("span.name", { id: lid }, label), t.el));
      return t;
    };
    const hue = line("Hue", 0, 360, v => Math.round(v) + " degrees"), sat = line("Saturation", 1, 1, v => Math.round(v * 100) + " percent"), val = line("Brightness", 2, 1, v => Math.round(v * 100) + " percent");
    const fid = uid("f"), field = h("input.hex", { id: fid, type: "text", maxlength: 7, spellcheck: "false", autocomplete: "off", "aria-describedby": fid + "-e" }), bad = h("span.bad", { id: fid + "-e", role: "alert" });
    const take = () => {
      let v = field.value.trim().toLowerCase().replace(/^#?/, "#");
      if (/^#[0-9a-f]{3}$/.test(v)) v = "#" + [...v.slice(1)].map(x => x + x).join("");
      if (!/^#[0-9a-f]{6}$/.test(v)) { bad.textContent = "Write six letters or digits, such as #7a1f1c."; field.setAttribute("aria-invalid", "true"); return; }
      bad.textContent = ""; field.removeAttribute("aria-invalid");
      hsv = hsvOf(v); o.put(asked(v), true); sync();
    };
    field.addEventListener("change", take);
    field.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") take(); });
    box.append(h("div.mixrow", h("label.name", { for: fid }, "Colour code"), field), bad);
    const paint = c => {
      hue.show(hsv[0]); sat.show(hsv[1]); val.show(hsv[2]);
      box.style.setProperty("--full", fromHsv(hsv[0], 1, 1));
      box.style.setProperty("--s0", fromHsv(hsv[0], 0, Math.max(0.2, hsv[2]))); box.style.setProperty("--s1", fromHsv(hsv[0], 1, Math.max(0.2, hsv[2])));
      box.style.setProperty("--v1", fromHsv(hsv[0], hsv[1], 1));
      if (document.activeElement !== field) field.value = c;
    };
    return { set(c) { const n = hsvOf(c); if (!n[1]) n[0] = hsv[0]; if (!n[2]) n[1] = hsv[1]; hsv = n; paint(c); if (document.activeElement !== field) { bad.textContent = ""; field.removeAttribute("aria-invalid"); } } };
  }

  function sync(mine) {
    const v = o.get(), hit = list.find(x => x.value === v), show = (hit && hit.show) || seen(v);
    chip.style.setProperty("--c", show);
    word.textContent = hit ? hit.name : "Your own mix";
    list.forEach(x => { x.el.setAttribute("aria-checked", String(x === hit)); x.el.tabIndex = x === hit || (!hit && x === list[0]) ? 0 : -1; });
    if (mix && mine !== true && !box.hidden) mix.set(show);
  }
  const el = h("section.colour", h("div.top", chip, h("h3.name", { id }, o.label), word), h("div.line", row, more), box);
  sync();
  return { el, sync };
}
