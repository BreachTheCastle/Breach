/* Brightheart second edition: a small Markdown renderer with drawn dice and symbols.
   Used by the second-edition pages and the Archive page. All marks are original drawings. */
(function () {
  "use strict";

  // Dice: a coloured shape. Diamond = d8, hexagon = d12, square = d6.
  const DICE = {
    ability:     { name: "Ability",     shape: "dm", color: "#3f9b52", size: "d8",  mark: "up1",   ink: "#fff" },
    proficiency: { name: "Proficiency", shape: "hx", color: "#e0b52c", size: "d12", mark: "up2",   ink: "#3a2a12" },
    boost:       { name: "Boost",       shape: "sq", color: "#79c3ea", size: "d6",  mark: "plus",  ink: "#16354a" },
    difficulty:  { name: "Difficulty",  shape: "dm", color: "#6b3f99", size: "d8",  mark: "down1", ink: "#fff" },
    challenge:   { name: "Challenge",   shape: "hx", color: "#b32a2a", size: "d12", mark: "down2", ink: "#fff" },
    setback:     { name: "Setback",     shape: "sq", color: "#1a1614", size: "d6",  mark: "minus", ink: "#fff" },
    darkness:    { name: "Darkness",    shape: "hx", color: "#4a2a5e", size: "d12", mark: "dark",  ink: "#e2c8f2" }
  };

  // Symbols: small original line drawings that take the current text colour.
  const SYM_PATHS = {
    success:   '<path fill="currentColor" d="M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5Z"/>',
    failure:   '<path d="M5 5 19 19M19 5 5 19" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
    advantage: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2l2.8 2.8M17 17l2.8 2.8M4.2 19.8 7 17M17 7l2.8-2.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    threat:    '<path fill="currentColor" d="M15 2.5a9.5 9.5 0 1 0 6.5 16 7.5 7.5 0 1 1-6.5-16Z"/>',
    triumph:   '<path fill="currentColor" d="M3 19 4.5 7l5 5L12 4l2.5 8 5-5L21 19Z"/>',
    despair:   '<path fill="currentColor" d="M12 2.5a8.5 8.5 0 0 0-8.5 8.5c0 3 1.5 5.2 4 6.4V21h9v-3.6c2.5-1.2 4-3.4 4-6.4A8.5 8.5 0 0 0 12 2.5Z"/><circle cx="8.6" cy="11" r="2" fill="var(--sym-hole,#1e1817)"/><circle cx="15.4" cy="11" r="2" fill="var(--sym-hole,#1e1817)"/>'
  };
  const SYM_NAMES = { success: "Success", failure: "Failure", advantage: "Advantage", threat: "Threat", triumph: "Triumph", despair: "Despair" };
  const SYM_CHARS = { "✦": "success", "✕": "failure", "☀": "advantage", "☾": "threat", "♔": "triumph", "☠": "despair" };

  // Dice: original SVG icons. Shape tells the size (diamond d8, hexagon d12, square d6), the inner mark tells the side:
  // chevrons up for your dice, chevrons down for the ones against you, plus and minus for Boost and Setback.
  const DIE_SHAPES = {
    dm: { body: '<path d="M12 1.2 22.8 12 12 22.8 1.2 12Z"/>', hi: '<path d="M12 1.2 22.8 12H1.2Z"/>' },
    hx: { body: '<path d="M6.4 2h11.2L23 12l-5.4 10H6.4L1 12Z"/>', hi: '<path d="M6.4 2h11.2L23 12H1Z"/>' },
    sq: { body: '<rect x="2.2" y="2.2" width="19.6" height="19.6" rx="3.6"/>', hi: '<path d="M5.8 2.2h12.4a3.6 3.6 0 0 1 3.6 3.6L2.2 18.2V5.8a3.6 3.6 0 0 1 3.6-3.6Z"/>' }
  };
  const DIE_MARKS = {
    up1: "M7.6 14.2 12 9.6l4.4 4.6", up2: "M7.6 11.6 12 7.2l4.4 4.4M7.6 16.6 12 12.2l4.4 4.4",
    down1: "M7.6 9.8 12 14.4l4.4-4.6", down2: "M7.6 7.4 12 11.8l4.4-4.4M7.6 12.4 12 16.8l4.4-4.4",
    plus: "M12 7.4v9.2M7.4 12h9.2", minus: "M7.4 12h9.2", dark: "M12 7.5 13.3 10.7 16.5 12 13.3 13.3 12 16.5 10.7 13.3 7.5 12 10.7 10.7Z"
  };
  function dieSvg(kind) {
    const d = DICE[kind], s = DIE_SHAPES[d.shape];
    const line = d.ink === "#fff" ? "#2b1d12" : "#3a2a12";
    const edge = kind === "setback" ? "#8a7d70" : line;
    const mark = d.mark === "dark" ? `<path d="${DIE_MARKS.dark}" fill="${d.ink}"/>` : `<path d="${DIE_MARKS[d.mark]}" fill="none" stroke="${d.ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    return `<g fill="${d.color}" stroke="${edge}" stroke-width="1.4" stroke-linejoin="round">${s.body}</g><g fill="#fff" opacity=".2">${s.hi}</g>${mark}`;
  }
  function die(kind, title) {
    const d = DICE[kind];
    if (!d) return "";
    const t = title === false ? "" : `<title>${d.name} die (${d.size})</title>`;
    return `<svg class="die die-${kind}" viewBox="0 0 24 24" role="img" aria-label="${d.name} die">${t}${dieSvg(kind)}</svg>`;
  }
  function sym(kind) {
    const p = SYM_PATHS[kind];
    if (!p) return "";
    return `<svg class="sym sym-${kind}" viewBox="0 0 24 24" role="img" aria-label="${SYM_NAMES[kind]}"><title>${SYM_NAMES[kind]}</title>${p}</svg>`;
  }

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Inline formatting. Input is already escaped.
  function inline(s, opts) {
    s = s.replace(/\{(ability|proficiency|boost|difficulty|challenge|setback|darkness)\}/g, (m, k) => die(k) + " " + DICE[k].name);
    s = s.replace(/\{die:(\w+)\}/g, (m, k) => die(k));
    s = s.replace(/\{(success|failure|advantage|threat|triumph|despair)\}/g, (m, k) => sym(k) + " " + SYM_NAMES[k]);
    s = s.replace(/\{sym:(\w+)\}/g, (m, k) => sym(k));
    if (opts && opts.symbols) s = s.replace(/[✦✕☀☾♔☠]/g, (c) => sym(SYM_CHARS[c]));
    s = s.replace(/\[\[([^\]]+)\]\]/g, "<b>$1</b>");
    s = s.replace(/\*\*\*([^*]+?)\*\*\*/g, "<b><i>$1</i></b>");
    s = s.replace(/\*\*([^*]+?)\*\*/g, "<b>$1</b>");
    s = s.replace(/(^|[^\w*])\*([^*\n]+?)\*(?!\w)/g, "$1<i>$2</i>");
    s = s.replace(/(^|[\s(])#([A-Z][A-Za-z-]+)/g, '$1<span class="tag">#$2</span>');
    return s;
  }

  const RES = {
    success: ["success", "Success"],
    threat: ["threat", "Success, with Threat left"],
    advantage: ["advantage", "Failure, with Advantage left"],
    failure: ["failure", "Failure"],
    triumph: ["triumph", "Triumph"],
    despair: ["despair", "Despair"]
  };

  function slug(s) {
    return String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  // Block rendering.
  function render(src, opts) {
    opts = opts || {};
    const lines = String(src || "").replace(/\r/g, "").split("\n");
    const out = [];
    let i = 0;
    const isTable = (l) => /^\s*\|.*\|\s*$/.test(l);
    const isList = (l) => /^\s*(?:[-*✦◆]|\d+\.)\s+/.test(l);
    while (i < lines.length) {
      let line = lines[i];
      if (!line.trim()) { i++; continue; }
      let m;
      if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
        const lvl = Math.min(6, m[1].length + (opts.shift || 0));
        const text = inline(esc(m[2]), opts);
        out.push(`<h${lvl} id="${(opts.idPrefix || "") + slug(m[2])}">${text}</h${lvl}>`);
        i++; continue;
      }
      if ((m = line.match(/^@(success|threat|advantage|failure|triumph|despair)\s+(.*)$/))) {
        const [k, label] = RES[m[1]];
        out.push(`<div class="res res-${k}"><span class="res-k">${sym(k)}${label}</span><span class="res-t">${inline(esc(m[2]), opts)}</span></div>`);
        i++; continue;
      }
      if ((m = line.match(/^\s*✷\s*(.*)$/))) { // v1.87 result lines
        out.push(`<p class="old-res">${inline(esc(m[1]), opts)}</p>`);
        i++; continue;
      }
      if (isTable(line)) {
        const rows = [];
        while (i < lines.length && isTable(lines[i])) { rows.push(lines[i]); i++; }
        const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        let head = null, body = rows;
        if (rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1])) { head = cells(rows[0]); body = rows.slice(2); }
        let h = '<div class="tbl"><table>';
        if (head) h += "<thead><tr>" + head.map((c) => `<th>${inline(esc(c), opts)}</th>`).join("") + "</tr></thead>";
        h += "<tbody>" + body.map((r) => "<tr>" + cells(r).map((c) => `<td>${inline(esc(c), opts)}</td>`).join("") + "</tr>").join("") + "</tbody></table></div>";
        out.push(h);
        continue;
      }
      if (isList(line)) {
        const ordered = /^\s*\d+\./.test(line);
        const items = [];
        while (i < lines.length && isList(lines[i]) && (/^\s*\d+\./.test(lines[i]) === ordered)) {
          items.push(lines[i].replace(/^\s*(?:[-*✦◆]|\d+\.)\s+/, ""));
          i++;
        }
        const tag = ordered ? "ol" : "ul";
        out.push(`<${tag}>` + items.map((t) => `<li>${inline(esc(t), opts)}</li>`).join("") + `</${tag}>`);
        continue;
      }
      // Paragraph: gather until a blank line or another block.
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|@\w+\s|\s*✷)/.test(lines[i]) && !isTable(lines[i]) && !isList(lines[i])) {
        para.push(lines[i]); i++;
      }
      if (!para.length) { para.push(lines[i]); i++; }
      out.push(`<p>${inline(esc(para.join("\n")), opts).replace(/\n/g, "<br>")}</p>`);
    }
    return out.join("\n");
  }

  window.BHMD = { render, inline, esc, die, sym, slug, DICE, SYM_NAMES };
})();
