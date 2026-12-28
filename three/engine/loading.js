/* The loading state: an ink drawing on parchment that fills in as the models
   arrive.  A sword and a flame inside a ring; the line is drawn first, then
   gold rises through it with the progress. */

const SVG = `
<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <clipPath id="bh3d-rise"><rect x="0" y="200" width="200" height="200"/></clipPath>
    <g id="bh3d-ring">
      <circle cx="100" cy="100" r="78"/>
      <circle cx="100" cy="100" r="70" stroke-dasharray="2 5"/>
    </g>
    <g id="bh3d-art">
      <path d="M100 30 L107 46 L104 128 L96 128 L93 46 Z"/>
      <path d="M100 40 L100 124"/>
      <path d="M76 128 Q100 120 124 128 L122 136 Q100 129 78 136 Z"/>
      <path d="M96 136 L96 158 L104 158 L104 136"/>
      <circle cx="100" cy="165" r="7"/>
      <path d="M52 118 Q42 100 54 86 Q54 98 62 100 Q58 84 68 72 Q70 90 78 98 Q82 110 74 120 Q64 128 52 118 Z"/>
      <path d="M148 118 Q158 100 146 86 Q146 98 138 100 Q142 84 132 72 Q130 90 122 98 Q118 110 126 120 Q136 128 148 118 Z"/>
    </g>
  </defs>
  <use href="#bh3d-ring" class="bh3d-ink"/>
  <use href="#bh3d-art" class="bh3d-ink"/>
  <use href="#bh3d-art" class="bh3d-gold" clip-path="url(#bh3d-rise)"/>
</svg>`;

const CSS = `
.bh3d-loading{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  background:radial-gradient(ellipse at 50% 42%,#f1e4c6 0%,#e2d0a6 62%,#cdb88a 100%);color:#2a1a12;transition:opacity .7s ease;z-index:5}
.bh3d-loading.done{opacity:0;pointer-events:none}
.bh3d-loading svg{width:min(42vw,190px);height:auto;overflow:visible}
.bh3d-ink{fill:none;stroke:#2a1a12;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:520;stroke-dashoffset:520;animation:bh3d-draw 1.6s ease-out forwards}
.bh3d-gold{fill:#b8862b;fill-opacity:.85;stroke:#7a1f1c;stroke-width:1.2;stroke-linejoin:round}
.bh3d-loading b{font:600 15px/1.2 "Cinzel",serif;letter-spacing:.18em;text-transform:uppercase;color:#7a1f1c}
.bh3d-loading i{font:italic 15px/1.3 "Alegreya",serif;color:#4a3626;min-height:1.3em}
@keyframes bh3d-draw{to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){.bh3d-ink{animation:none;stroke-dashoffset:0}.bh3d-loading{transition:none}}
`;

export function createLoading(host, title = "Setting the scene") {
  if (!document.getElementById("bh3d-loading-css")) {
    const st = document.createElement("style");
    st.id = "bh3d-loading-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement("div");
  el.className = "bh3d-loading";
  el.setAttribute("role", "status");
  el.innerHTML = SVG + "<b></b><i></i>";
  el.querySelector("b").textContent = title;
  host.appendChild(el);
  const rect = el.querySelector("#bh3d-rise rect"), note = el.querySelector("i");
  return {
    el,
    progress(p, text) {
      rect.setAttribute("y", String(200 - 200 * Math.max(0, Math.min(1, p))));
      if (text != null) note.textContent = text;
    },
    fail(text) { note.textContent = text; el.classList.add("failed"); },
    done() { rect.setAttribute("y", "0"); el.classList.add("done"); setTimeout(() => el.remove(), 900); },
  };
}
