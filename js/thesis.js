/* =========================================================
   Thesis page: charts drawn as SVG from window.SITE_DATA (js/thesis-data.js)
   and the result values below. Monochrome + the champagne accent, like the rest
   of the site. Every chart re-draws when its box changes width, has a hover /
   keyboard tooltip, and a data view (table or CSV) underneath.
   Loaded after main.js, so it can use t() and LANG for German.
   ========================================================= */
(() => {
  "use strict";
  const D = window.SITE_DATA || {};
  const NS = "http://www.w3.org/2000/svg";
  const tr = (s) => (typeof t === "function" ? t(s) : s);
  const DEc = typeof LANG !== "undefined" && LANG === "de";
  const cv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const C = () => ({
    ink: cv("--text"), ink2: cv("--text-2"), muted: cv("--text-3"), acc: cv("--accent"),
    s1: cv("--text"), s2: cv("--accent"), s3: "#8c8c8c", s4: "#4f4f4f",
    grid: "#1c1c1c", axis: "#2c2c2c", surface: cv("--surface"), lo: "#2e2e2e",
  });

  /* ---------- helpers ---------- */
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, attrs) {
    const n = el("text", Object.assign({ x, y }, attrs || {}), parent);
    n.textContent = s;
    return n;
  }
  function scale(d0, d1, r0, r1) {
    const f = (x) => r0 + ((x - d0) / (d1 - d0)) * (r1 - r0);
    f.inv = (p) => d0 + ((p - r0) / (r1 - r0)) * (d1 - d0);
    return f;
  }
  function ticks(lo, hi, n) {
    const raw = (hi - lo) / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(raw))), e = raw / mag;
    const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag, out = [];
    for (let x = Math.ceil(lo / step - 1e-9) * step; x <= hi + 1e-9; x += step) out.push(+x.toFixed(10));
    return out;
  }
  const fmt = (x, d) => {
    if (x === null || x === undefined || Number.isNaN(x)) return "–";
    const s = (+x).toFixed(d).replace("-", "−");
    return DEc ? s.replace(".", ",") : s;
  };
  function svgFor(box, w, h, label) {
    const s = el("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: "img", "aria-label": tr(label || "") });
    box.appendChild(s);
    return s;
  }
  function hbarPath(x0, x1, y, h, r) {
    r = Math.min(r, Math.abs(x1 - x0), h / 2);
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  }

  /* ---------- one tooltip for the page ---------- */
  const tip = document.createElement("div");
  tip.className = "th-tip";
  tip.setAttribute("aria-hidden", "true");
  document.body.appendChild(tip);
  function showTip(pt, title, rows) {
    tip.replaceChildren();
    if (title) { const h = document.createElement("div"); h.className = "th-tip-h"; h.textContent = title; tip.appendChild(h); }
    for (const r of rows) {
      const row = document.createElement("div"); row.className = "th-tip-r";
      if (r.color) { const k = document.createElement("span"); k.className = "th-tip-k" + (r.dot ? " dot" : ""); k.style.background = r.color; row.appendChild(k); }
      const b = document.createElement("b"); b.textContent = r.value; row.appendChild(b);
      if (r.label) { const l = document.createElement("span"); l.textContent = r.label; row.appendChild(l); }
      tip.appendChild(row);
    }
    tip.classList.add("on");
    const pad = 14, rb = tip.getBoundingClientRect();
    let x = pt.x + pad, y = pt.y + pad;
    if (x + rb.width > innerWidth - 8) x = pt.x - rb.width - pad;
    if (y + rb.height > innerHeight - 8) y = pt.y - rb.height - pad;
    tip.style.transform = `translate(${Math.max(8, x)}px,${Math.max(8, y)}px)`;
  }
  const hideTip = () => tip.classList.remove("on");
  function interactive(node, title, rows) {
    node.setAttribute("tabindex", "0");
    node.classList.add("hit");
    node.addEventListener("pointermove", (e) => showTip({ x: e.clientX, y: e.clientY }, title, rows));
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); showTip({ x: r.left + r.width / 2, y: r.top }, title, rows); });
    node.addEventListener("blur", hideTip);
  }
  function legend(box, items) {
    const lg = document.createElement("div"); lg.className = "th-legend";
    for (const it of items) {
      const s = document.createElement("span"), k = document.createElement("i");
      k.className = it.kind || "line"; k.style.background = it.color;
      s.appendChild(k); s.appendChild(document.createTextNode(tr(it.name))); lg.appendChild(s);
    }
    box.appendChild(lg);
  }

  /* Row charts stack on narrow screens: label above the row, plot across the full width. */
  function rowGeom(w, rowH0, wide) {
    const stacked = w < 400;
    return { stacked, lab: stacked ? 8 : wide, rowH: rowH0 + (stacked ? 18 : 0), off: stacked ? 18 : 0 };
  }
  function rowLabel(g, G, lab, rowTop, cy, label, cls, sub) {
    if (G.stacked) text(g, 0, rowTop + 14, sub ? `${tr(label)} · ${tr(sub)}` : tr(label), { class: cls + " st" });
    else {
      const n = text(g, lab - 10, cy + 4, tr(label), { class: cls, "text-anchor": "end" });
      if (sub) { n.setAttribute("y", cy - 2); text(g, lab - 10, cy + 13, tr(sub), { class: "ax", "text-anchor": "end" }); }
    }
  }
  const xTitle = (s, G, lab, w, right, h, str) =>
    text(s, G.stacked ? 0 : (lab + w - right) / 2, h - 4, tr(str || ""), { class: "ax", "text-anchor": G.stacked ? "start" : "middle" });

  /* ---------- horizontal bars with error whiskers ---------- */
  function hbar(box, w, o) {
    const c = C(), G = rowGeom(w, 40, Math.min(170, Math.max(110, w * 0.3)));
    const lab = G.lab, rowH = G.rowH, right = 56, top = 22, barH = 16;
    const h = top + o.rows.length * rowH + 40, s = svgFor(box, w, h, o.label);
    const x = scale(o.domain[0], o.domain[1], lab, w - right), base = top + o.rows.length * rowH;
    for (const v of ticks(o.domain[0], o.domain[1], 5)) {
      el("line", { x1: x(v), x2: x(v), y1: top - 2, y2: base, stroke: c.grid }, s);
      text(s, x(v), base + 18, fmt(v, 1), { class: "ax", "text-anchor": "middle" });
    }
    for (const r of o.refs || []) {
      el("line", { x1: x(r.v), x2: x(r.v), y1: top - 14, y2: base, stroke: c.muted }, s);
      text(s, x(r.v) + 4, top - 6, tr(r.label), { class: "ax" });
    }
    el("line", { x1: lab, x2: lab, y1: top - 2, y2: base, stroke: c.axis }, s);
    o.rows.forEach((r, i) => {
      const rowTop = top + i * rowH, y = rowTop + G.off + (rowH - G.off - barH) / 2, g = el("g", {}, s);
      el("rect", { x: 0, y: rowTop, width: w, height: rowH, fill: "transparent" }, g);
      rowLabel(g, G, lab, rowTop, y + barH / 2, r.label, "lbl" + (r.hi ? " strong" : ""), r.sub);
      el("path", { d: hbarPath(x(o.domain[0]), x(r.value), y, barH, 4), fill: r.hi ? c.acc : c.lo }, g);
      const a = x(r.value - r.err), b = x(r.value + r.err), my = y + barH / 2;
      el("line", { x1: a, x2: b, y1: my, y2: my, stroke: c.ink2, "stroke-width": 1.4 }, g);
      el("line", { x1: a, x2: a, y1: y + 3, y2: y + barH - 3, stroke: c.ink2, "stroke-width": 1.4 }, g);
      el("line", { x1: b, x2: b, y1: y + 3, y2: y + barH - 3, stroke: c.ink2, "stroke-width": 1.4 }, g);
      text(g, b + 6, my + 4, fmt(r.value, 3), { class: "val" + (r.hi ? " strong" : "") });
      interactive(g, tr(r.label), [{ value: `${fmt(r.value, 3)} ± ${fmt(r.err, 3)}`, label: tr(o.metric) }, { value: fmt(r.f1, 3), label: "Esca F1" }]);
    });
    xTitle(s, G, lab, w, right, h, o.xTitle);
  }

  /* ---------- dots with intervals (no zero baseline needed) ---------- */
  function dots(box, w, o) {
    const c = C(), G = rowGeom(w, o.rowH || 40, Math.min(190, Math.max(120, w * 0.34)));
    const lab = G.lab, rowH = G.rowH, right = 64, top = 6;
    const h = top + o.rows.length * rowH + 40, s = svgFor(box, w, h, o.label);
    const x = scale(o.domain[0], o.domain[1], lab + (G.stacked ? 8 : 0), w - right), base = top + o.rows.length * rowH;
    const cyOf = (i) => top + i * rowH + G.off + (rowH - G.off) / 2;
    for (const v of ticks(o.domain[0], o.domain[1], o.nt || 5)) {
      el("line", { x1: x(v), x2: x(v), y1: top - 2, y2: base, stroke: c.grid }, s);
      text(s, x(v), base + 18, fmt(v, o.tickDigits ?? 2), { class: "ax", "text-anchor": "middle" });
    }
    o.rows.forEach((r, i) => {
      const rowTop = top + i * rowH, cy = cyOf(i), g = el("g", {}, s);
      const col = r.color ? c[r.color] : r.hi ? c.acc : c.ink2;
      el("rect", { x: 0, y: rowTop, width: w, height: rowH, fill: "transparent" }, g);
      el("line", { x1: lab, x2: w - right, y1: cy, y2: cy, stroke: c.grid }, g);
      rowLabel(g, G, lab, rowTop, cy, r.label, "lbl" + (r.hi ? " strong" : ""));
      if (r.lo !== undefined) {
        el("line", { x1: x(r.lo), x2: x(r.up), y1: cy, y2: cy, stroke: col, "stroke-width": 2, "stroke-linecap": "round" }, g);
        for (const e of [r.lo, r.up]) el("line", { x1: x(e), x2: x(e), y1: cy - 6, y2: cy + 6, stroke: col, "stroke-width": 2 }, g);
      }
      el("circle", { cx: x(r.value), cy, r: 6, fill: col, stroke: c.surface, "stroke-width": 2 }, g);
      const vt = r.valueText ? r.valueText.replace(/\d\.\d+/g, (m) => fmt(+m, m.split(".")[1].length)) : fmt(r.value, o.digits ?? 3);
      text(g, (r.lo !== undefined ? x(r.up) : x(r.value)) + 10, cy + 4, vt, { class: "val" + (r.hi ? " strong" : "") });
      interactive(g, tr(r.label), [{ value: vt, label: tr(r.tipLabel || o.metric), color: col, dot: true }]);
    });
    if (o.arrow) {
      const a = o.arrow, y1 = cyOf(a.from), y2 = cyOf(a.to), x1 = x(a.x1), x2 = x(a.x2);
      const m = el("marker", { id: "arr-" + box.dataset.chart, viewBox: "0 0 10 10", refX: 5, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, el("defs", {}, s));
      el("path", { d: "M0,0L10,5L0,10z", fill: c.muted }, m);
      el("path", { d: `M${x1},${y1 + 8} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2 - 9}`, fill: "none", stroke: c.muted, "stroke-width": 1.4, "marker-end": `url(#arr-${box.dataset.chart})` }, s);
      if (!G.stacked) text(s, Math.max(x1, x2) + 12, (y1 + y2) / 2 + 4, tr(a.label), { class: "ax" });
    }
    xTitle(s, G, lab, w, right, h, o.xTitle);
  }

  /* ---------- dumbbell: cross-validated → new day ---------- */
  function dumbbell(box, w, o) {
    const c = C();
    legend(box, [{ name: o.aName, color: c.s3, kind: "dot" }, { name: o.bName, color: c.acc, kind: "dot" }]);
    const narrow = w < 560, G = rowGeom(w, 46, Math.min(180, Math.max(104, w * 0.27)));
    const lab = G.lab, rowH = G.rowH, right = narrow ? 30 : 170, top = 6;
    const h = top + o.rows.length * rowH + 40, s = svgFor(box, w, h, o.label);
    const x = scale(o.domain[0], o.domain[1], lab + (G.stacked ? 8 : 0), w - right), base = top + o.rows.length * rowH;
    for (const v of ticks(o.domain[0], o.domain[1], 5)) {
      el("line", { x1: x(v), x2: x(v), y1: top - 2, y2: base, stroke: c.grid }, s);
      text(s, x(v), base + 18, fmt(v, 1), { class: "ax", "text-anchor": "middle" });
    }
    el("line", { x1: x(0.5), x2: x(0.5), y1: top - 2, y2: base, stroke: c.muted }, s);
    text(s, x(0.5) + 4, base - 6, tr("chance"), { class: "ax" });
    if (!narrow) text(s, w - right + 14, top + 2, tr(o.noteTitle), { class: "ax" });
    o.rows.forEach((r, i) => {
      const rowTop = top + i * rowH, cy = rowTop + G.off + (rowH - G.off) / 2 + 4, g = el("g", {}, s);
      el("rect", { x: 0, y: rowTop, width: w, height: rowH, fill: "transparent" }, g);
      const note = `${r.fa} ${tr("of 22 healthy")}`;
      rowLabel(g, G, lab, rowTop, cy, G.stacked ? `${tr(r.label)} · ${r.fa}/22 ${tr("false alarms")}` : r.label, "lbl" + (r.hi ? " strong" : ""));
      if (narrow && !G.stacked) text(g, lab - 10, cy + 18, note, { class: "ax", "text-anchor": "end" });
      el("line", { x1: x(r.a), x2: x(r.b), y1: cy, y2: cy, stroke: r.hi ? c.ink2 : c.axis, "stroke-width": 2 }, g);
      el("circle", { cx: x(r.a), cy, r: 6, fill: c.s3, stroke: c.surface, "stroke-width": 2 }, g);
      el("circle", { cx: x(r.b), cy, r: 6, fill: c.acc, stroke: c.surface, "stroke-width": 2 }, g);
      text(g, x(r.b) - 10, cy + 4, fmt(r.b, 3), { class: "val" + (r.hi ? " strong" : ""), "text-anchor": "end" });
      if (!narrow) text(g, w - right + 14, cy + 4, note, { class: "lbl" + (r.hi ? " strong" : "") });
      interactive(g, tr(r.label), [
        { value: fmt(r.a, 3), label: tr(o.aName), color: c.s3, dot: true },
        { value: fmt(r.b, 3), label: tr(o.bName), color: c.acc, dot: true },
        { value: note, label: tr("false alarms") },
      ]);
    });
    xTitle(s, G, lab, w, right, h, "Balanced accuracy");
  }

  /* ---------- line chart with crosshair ---------- */
  function line(box, w, o) {
    const c = C(), series = o.series.map((sr) => Object.assign({}, sr, { color: c[sr.c] }));
    if (series.length > 1) legend(box, series.map((sr) => ({ name: sr.name, color: sr.color })));
    const h = o.h || 280, L = 46, R = 16, T = o.yLabel ? 26 : 12, B = 34, s = svgFor(box, w, h, o.label);
    if (o.yLabel) text(s, 0, 11, tr(o.yLabel), { class: "ax" });
    const xs = o.x, x = scale(o.xd[0], o.xd[1], L, w - R), y = scale(o.yd[0], o.yd[1], h - B, T);
    for (const v of ticks(o.yd[0], o.yd[1], o.ny || 5)) {
      el("line", { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: c.grid }, s);
      text(s, L - 8, y(v) + 4, fmt(v, 0), { class: "ax", "text-anchor": "end" });
    }
    for (const v of ticks(o.xd[0], o.xd[1], Math.max(3, Math.min(8, Math.floor(w / 90)))))
      text(s, x(v), h - B + 18, fmt(v, o.xDigits ?? 0), { class: "ax", "text-anchor": "middle" });
    const zero = y(Math.max(o.yd[0], 0));
    el("line", { x1: L, x2: w - R, y1: zero, y2: zero, stroke: c.axis }, s);
    for (const r of o.refs || []) {
      el("line", { x1: L, x2: w - R, y1: y(r.v), y2: y(r.v), stroke: c.muted }, s);
      text(s, r.left ? L + 6 : w - R - 4, y(r.v) + (r.below ? 14 : -5), tr(r.label), { class: "ax", "text-anchor": r.left ? "start" : "end" });
    }
    for (const sr of series) {
      let d = "", pen = false;
      for (let i = 0; i < xs.length; i++) {
        const v = sr.values[i];
        if (v === null || v === undefined || xs[i] < o.xd[0] || xs[i] > o.xd[1]) { pen = false; continue; }
        d += (pen ? "L" : "M") + x(xs[i]).toFixed(1) + "," + y(Math.max(o.yd[0], Math.min(o.yd[1], v))).toFixed(1);
        pen = true;
      }
      el("path", { d, fill: "none", stroke: sr.color, "stroke-width": sr.w || 1.8, "stroke-linejoin": "round", "stroke-linecap": "round" }, s);
    }
    for (const a of o.notes || []) {
      el("circle", { cx: x(a.x), cy: y(a.y), r: 4.5, fill: "none", stroke: c.ink, "stroke-width": 1.4 }, s);
      const n = text(s, x(a.x) + 10, y(a.y) - 8, tr(a.label), { class: "lbl" });
      if (x(a.x) + 10 + n.getComputedTextLength() > w - R) { n.setAttribute("text-anchor", "end"); n.setAttribute("x", x(a.x) - 10); }
    }
    if (o.xTitle) text(s, w - R, h - 2, tr(o.xTitle), { class: "ax", "text-anchor": "end" });
    const ch = el("line", { y1: T, y2: h - B, stroke: c.ink2, opacity: 0 }, s), dg = el("g", { opacity: 0 }, s);
    const dts = series.map((sr) => el("circle", { r: 4.5, fill: sr.color, stroke: c.surface, "stroke-width": 2 }, dg));
    const hit = el("rect", { x: L, y: T, width: w - L - R, height: h - T - B, fill: "transparent", tabindex: 0, class: "hit" }, s);
    let ki = null;
    function at(px, pt) {
      const xv = x.inv(px);
      let lo = 0, hi = xs.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] < xv) lo = m; else hi = m; }
      const i = Math.abs(xs[lo] - xv) < Math.abs(xs[hi] - xv) ? lo : hi;
      ch.setAttribute("x1", x(xs[i])); ch.setAttribute("x2", x(xs[i])); ch.setAttribute("opacity", 1); dg.setAttribute("opacity", 1);
      const rows = [];
      series.forEach((sr, k) => {
        const v = sr.values[i];
        if (v === null || v === undefined) { dts[k].setAttribute("opacity", 0); return; }
        dts[k].setAttribute("opacity", 1); dts[k].setAttribute("cx", x(xs[i])); dts[k].setAttribute("cy", y(Math.max(o.yd[0], Math.min(o.yd[1], v))));
        rows.push({ value: fmt(v, o.tipDigits ?? 1) + (o.unit || ""), label: tr(sr.name), color: sr.color });
      });
      showTip(pt, `${tr(o.xName || "t")} = ${fmt(xs[i], 2)} s`, rows);
      return i;
    }
    const off = () => { ch.setAttribute("opacity", 0); dg.setAttribute("opacity", 0); hideTip(); };
    hit.addEventListener("pointermove", (e) => { const r = s.getBoundingClientRect(); ki = at((e.clientX - r.left) * (w / r.width), { x: e.clientX, y: e.clientY }); });
    hit.addEventListener("pointerleave", off);
    hit.addEventListener("blur", off);
    hit.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      ki = ki === null ? 0 : Math.max(0, Math.min(xs.length - 1, ki + (e.key === "ArrowRight" ? 3 : -3)));
      const r = s.getBoundingClientRect();
      at(x(xs[ki]), { x: r.left + (x(xs[ki]) * r.width) / w, y: r.top + 20 });
    });
  }

  /* ---------- x/y map in metres, equal aspect, nearest-point hover ---------- */
  function xymap(box, w, o) {
    const c = C();
    legend(box, o.legend.map((l) => Object.assign({}, l, { color: c[l.c] })));
    const pad = 36, [x0, x1, y0, y1] = o.bounds;
    const k = Math.min((w - pad - 12) / (x1 - x0), (o.maxH || 420) / (y1 - y0));
    const pw = (x1 - x0) * k, ph = (y1 - y0) * k, h = ph + pad + 14, s = svgFor(box, w, h, o.label);
    const ox = pad + (w - pad - 12 - pw) / 2, X = (e) => ox + (e - x0) * k, Y = (n) => 10 + (y1 - n) * k;
    const step = ticks(0, Math.max(x1 - x0, y1 - y0), 6)[1];
    for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) {
      el("line", { x1: X(v), x2: X(v), y1: Y(y1), y2: Y(y0), stroke: c.grid }, s);
      text(s, X(v), Y(y0) + 16, fmt(v, 0), { class: "ax", "text-anchor": "middle" });
    }
    for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) {
      el("line", { x1: X(x0), x2: X(x1), y1: Y(v), y2: Y(v), stroke: c.grid }, s);
      text(s, X(x0) - 6, Y(v) + 4, fmt(v, 0), { class: "ax", "text-anchor": "end" });
    }
    text(s, X(x1), Y(y0) + 32, tr("metres east · metres north"), { class: "ax", "text-anchor": "end" });
    const pts = [];
    for (const Ly of o.layers) {
      const col = c[Ly.c];
      if (Ly.type === "path") {
        el("path", { d: Ly.pts.map((p, i) => (i ? "L" : "M") + X(p[1]).toFixed(1) + "," + Y(p[2]).toFixed(1)).join(""), fill: "none", stroke: col, "stroke-width": 1.8, "stroke-linejoin": "round", opacity: 0.9 }, s);
        for (const p of Ly.pts) pts.push({ x: X(p[1]), y: Y(p[2]), title: `t = ${p[0].toFixed(0)} s`, rows: [{ value: `${fmt(p[1], 1)} m E, ${fmt(p[2], 1)} m N`, color: col }] });
      } else if (Ly.type === "ring") {
        for (const p of Ly.pts) el("circle", { cx: X(p[0]), cy: Y(p[1]), r: Ly.r * k, fill: col, "fill-opacity": 0.07, stroke: col, "stroke-width": 1 }, s);
      } else if (Ly.type === "points") {
        Ly.pts.forEach((p, i) => {
          const cx = X(p[0]), cy = Y(p[1]), cp = Ly.color ? c[Ly.color(p)] : col;
          if (Ly.shape && Ly.shape(p) === "diamond") el("path", { d: `M${cx},${cy - 6}L${cx + 6},${cy}L${cx},${cy + 6}L${cx - 6},${cy}Z`, fill: cp, stroke: c.surface, "stroke-width": 1.5 }, s);
          else el("circle", { cx, cy, r: Ly.r || 5, fill: cp, stroke: c.surface, "stroke-width": 2 }, s);
          if (Ly.labels) text(s, cx + 9, cy - 7, String(i + 1), { class: "lbl strong" });
          pts.push({ x: cx, y: cy, title: Ly.tip(p, i), rows: Ly.rows(p, i, cp), prio: 1 });
        });
      } else if (Ly.type === "label") {
        text(s, X(Ly.at[0]), Y(Ly.at[1]), tr(Ly.text), { class: "lbl", "text-anchor": Ly.anchor || "start" });
      }
    }
    const ring = el("circle", { r: 8, fill: "none", stroke: c.ink, "stroke-width": 1.4, opacity: 0 }, s);
    const hit = el("rect", { x: 0, y: 0, width: w, height: h, fill: "transparent", class: "hit" }, s);
    hit.addEventListener("pointermove", (e) => {
      const r = s.getBoundingClientRect(), px = (e.clientX - r.left) * (w / r.width), py = (e.clientY - r.top) * (h / r.height);
      let best = null, bd = 24 * 24;
      for (const p of pts) { const d = (p.x - px) ** 2 + (p.y - py) ** 2 - (p.prio ? 60 : 0); if (d < bd) { bd = d; best = p; } }
      if (!best) { ring.setAttribute("opacity", 0); hideTip(); return; }
      ring.setAttribute("cx", best.x); ring.setAttribute("cy", best.y); ring.setAttribute("opacity", 1);
      showTip({ x: e.clientX, y: e.clientY }, best.title, best.rows);
    });
    hit.addEventListener("pointerleave", () => { ring.setAttribute("opacity", 0); hideTip(); });
  }

  /* ---------- the charts ---------- */
  const charts = {}, tables = {};

  const CV = [
    ["Index threshold", "1 number per leaf", 0.785, 0.071, 0.696],
    ["Best-feature threshold", "1 number per leaf", 0.849, 0.026, 0.776],
    ["Logistic regression", "29 features", 0.842, 0.014, 0.778],
    ["Random forest", "29 features", 0.854, 0.054, 0.798],
    ["ResNet-18", "the whole image", 0.953, 0.026, 0.942],
  ];
  charts.cv = (b, w) => hbar(b, w, {
    label: "Balanced accuracy of five methods under 5-fold cross-validation", domain: [0, 1],
    metric: "balanced accuracy ± sd over folds", xTitle: "Balanced accuracy (5-fold cross-validation, 169 leaves)",
    refs: [{ v: 0.5, label: "chance" }],
    rows: CV.map((r, i) => ({ label: r[0], sub: r[1], value: r[2], err: r[3], f1: r[4], hi: i === 4 })),
  });
  tables.cv = { cols: ["Method", "Input per leaf", "Balanced accuracy", "± sd", "Esca F1"], rows: CV };

  const TR = [["Index threshold", 0.785, 0.6, 15], ["Best-feature threshold", 0.849, 0.623, 14], ["Logistic regression", 0.842, 0.616, 13], ["ResNet-18", 0.953, 0.807, 3]];
  charts.transfer = (b, w) => dumbbell(b, w, {
    label: "Balanced accuracy under cross-validation and on an unseen capture day",
    aName: "Cross-validated (both days mixed)", bName: "Trained 21 Sep → tested 6 Oct", domain: [0.45, 1], noteTitle: "False alarms on 6 Oct",
    rows: TR.map((r, i) => ({ label: r[0], a: r[1], b: r[2], fa: r[3], hi: i === 3 })),
  });
  tables.transfer = { cols: ["Method", "Cross-validated", "Trained 21 Sep → tested 6 Oct", "False alarms (of 22 healthy)"], rows: TR };

  charts.drift = (b, w) => {
    legend(b, [{ name: "Healthy leaves", color: C().s1, kind: "dot" }, { name: "Esca leaves", color: C().acc, kind: "dot" }]);
    dots(b, w, {
      label: "Red fraction of healthy and Esca leaves on the two capture days", domain: [0.33, 0.365], tickDigits: 3, digits: 4, nt: 4, rowH: 36,
      metric: "red fraction (90th percentile)", xTitle: "Red fraction of the leaf (90th percentile)",
      rows: [{ label: "Healthy · 21 Sep", value: 0.3375, color: "s1" }, { label: "Healthy · 6 Oct", value: 0.356, color: "s1" }, { label: "Esca · 21 Sep", value: 0.3614, color: "acc" }],
      arrow: { from: 0, to: 1, x1: 0.3375, x2: 0.356, label: "15 days later" },
    });
  };
  tables.drift = { cols: ["Group", "Red fraction (90th percentile)"], rows: [["Healthy · 21 Sep", 0.3375], ["Healthy · 6 Oct", 0.356], ["Esca · 21 Sep", 0.3614]] };

  charts.nir = (b, w) => dots(b, w, {
    label: "ResNet-18 with and without the near-infrared band", domain: [0.88, 0.97], tickDigits: 2,
    metric: "balanced accuracy ± sd over seeds", xTitle: "Balanced accuracy (4 seeds × 5 folds)",
    rows: [
      { label: "Red + Green + NIR", value: 0.939, lo: 0.924, up: 0.954, hi: true, valueText: "0.939 ± 0.015" },
      { label: "NIR replaced by Green", value: 0.921, lo: 0.91, up: 0.932, valueText: "0.921 ± 0.011" },
      { label: "NIR set to zero", value: 0.92, lo: 0.9, up: 0.94, valueText: "0.920 ± 0.020" },
    ],
  });
  tables.nir = { cols: ["ResNet-18 input", "Balanced accuracy", "± sd", "Esca F1"], rows: [["Red + Green + NIR", 0.939, 0.015, 0.923], ["NIR replaced by Green", 0.921, 0.011, 0.9], ["NIR set to zero", 0.92, 0.02, 0.902]] };

  charts.crop = (b, w) => dots(b, w, {
    label: "Accuracy on the unseen day by type of crop", domain: [0.6, 0.95], tickDigits: 1, nt: 4,
    metric: "balanced accuracy (range over 4 seeds)", xTitle: "Balanced accuracy on the new day (range: 4 seeds)",
    rows: [
      { label: "Hand-drawn box", value: 0.807, lo: 0.713, up: 0.844 },
      { label: "Automatic centre crop", value: 0.815, lo: 0.769, up: 0.902, hi: true },
      { label: "Whole frame", value: 0.684, lo: 0.658, up: 0.719 },
    ],
  });
  tables.crop = { cols: ["What the model is given", "Balanced accuracy", "± sd", "Range over seeds"], rows: [["Hand-drawn box", 0.807, 0.055, "0.713 – 0.844"], ["Automatic centre crop", 0.815, 0.052, "0.769 – 0.902"], ["Whole frame", 0.684, 0.022, "0.658 – 0.719"]] };

  charts.trip = (b, w) => line(b, w, {
    label: "Motor currents while spinning on rough ground, 3 November", yLabel: "motor current, A",
    x: D.trip.t, xd: [40, 68], yd: [-32, 26], ny: 6, h: 300,
    series: [{ name: "Left track current", values: D.trip.left, c: "s1" }, { name: "Right track current", values: D.trip.right, c: "s2" }],
    refs: [{ v: 20, label: "+20 A limit" }, { v: -20, label: "−20 A limit", below: true }, { v: -28, label: "trip line: 20 A + 8 A margin", below: true }],
    notes: [{ x: 59.72, y: -27.74, label: "right motor trips at −27.7 A" }],
    unit: " A", xName: "time", xTitle: "seconds into the recording",
  });
  tables.trip = { csv: "motor_trip_2026-11-03.csv", cols: ["time_s", "left_current_A", "right_current_A"], rows: () => D.trip.t.map((v, i) => [v, D.trip.left[i], D.trip.right[i]]) };

  charts.tuning = (b, w) => {
    const s = D.tuning.series;
    line(b, w, {
      label: "Average speed step responses for four controller settings", yLabel: "speed, % of target",
      x: D.tuning.t, xd: [-0.2, 3], yd: [-5, 120], ny: 6, h: 300, xDigits: 1,
      series: [
        { name: "Kp 0.8 / Ki 2.5 (chosen)", values: s["0.8 / 2.5 (chosen)"], c: "s2", w: 2.6 },
        { name: "Kp 0.3 / Ki 1.0 (before)", values: s["0.3 / 1.0 (old)"], c: "s1" },
        { name: "Kp 1.12, P only", values: s["1.12 / 0 (P only)"], c: "s3" },
        { name: "Kp 0.3, P only", values: s["0.3 / 0 (P only)"], c: "s4" },
      ],
      refs: [{ v: 100, label: "target 0.15 m/s", left: true }, { v: 90, label: "90 %", left: true, below: true }],
      unit: " %", xName: "time after the step", xTitle: "seconds after the step",
    });
  };
  tables.tuning = { csv: "speed_steps_2026-11-11.csv", cols: ["t_s", "kp0.8_ki2.5_pct", "kp0.3_ki1.0_pct", "kp1.12_p_only_pct", "kp0.3_p_only_pct"],
    rows: () => D.tuning.t.map((v, i) => [v, ...["0.8 / 2.5 (chosen)", "0.3 / 1.0 (old)", "1.12 / 0 (P only)", "0.3 / 0 (P only)"].map((k) => D.tuning.series[k][i])]) };

  charts.longspeed = (b, w) => line(b, w, {
    label: "Seven-second step: speed", yLabel: "speed, % of target", x: D.longstep.t, xd: [-0.2, 7.5], yd: [-10, 125], ny: 5, h: 190,
    series: [{ name: "Speed", values: D.longstep.speed, c: "s1" }], refs: [{ v: 100, label: "target", left: true }], unit: " %", xName: "t",
  });
  charts.longcurrent = (b, w) => line(b, w, {
    label: "Seven-second step: motor current", yLabel: "motor current, A", x: D.longstep.t, xd: [-0.2, 7.5], yd: [0, 6], ny: 3, h: 170,
    series: [{ name: "Motor current", values: D.longstep.current, c: "s2" }], unit: " A", tipDigits: 2, xName: "t", xTitle: "seconds after the step",
  });
  tables.longcurrent = { csv: "long_step_2026-11-11.csv", cols: ["t_s", "speed_pct_of_target", "current_A"], rows: () => D.longstep.t.map((v, i) => [v, D.longstep.speed[i], D.longstep.current[i]]) };

  charts.gpsrun = (b, w) => {
    const g = D.gpsrun;
    xymap(b, w, {
      label: "GPS track of the autonomous waypoint run on 26 October", bounds: [-2.5, 15, -2.5, 10.5], maxH: 380,
      legend: [{ name: "GPS track while driving itself", c: "s1" }, { name: "Recorded waypoint (1.5 m arrival radius)", c: "acc", kind: "dot" }],
      layers: [
        { type: "ring", pts: g.wp, r: 1.5, c: "acc" },
        { type: "path", pts: g.track, c: "s1" },
        { type: "points", pts: g.wp, c: "acc", labels: true, tip: (p, i) => `${tr("Waypoint")} ${i + 1}`, rows: (p, i, col) => [{ value: `${fmt(p[0], 1)} m E, ${fmt(p[1], 1)} m N`, color: col, dot: true }] },
        { type: "points", pts: [[g.track[0][1], g.track[0][2]]], c: "ink", r: 4, tip: () => tr("Start"), rows: () => [] },
        { type: "label", at: [10.0, 8.5], text: "start", anchor: "end" },
        { type: "label", at: [13.9, 10.0], text: "3 m drive to find its heading", anchor: "end" },
      ],
    });
  };
  tables.gpsrun = { csv: "gps_waypoint_run_2026-10-26.csv", cols: ["t_s", "east_m", "north_m"], rows: () => D.gpsrun.track };

  charts.survey = (b, w) => xymap(b, w, {
    label: "Positions of 103 GPS-tagged photos with mock labels", bounds: [-12, 55, -23, 24], maxH: 340,
    legend: [{ name: "Healthy (mock label)", c: "s3", kind: "dot" }, { name: "Esca (mock label)", c: "acc", kind: "diamond" }],
    layers: [{ type: "points", pts: D.survey, r: 4.5, color: (p) => (p[2] === "esca" ? "acc" : "s3"), shape: (p) => (p[2] === "esca" ? "diamond" : "circle"),
      tip: (p) => tr(p[2] === "esca" ? "Esca (mock label)" : "Healthy (mock label)"),
      rows: (p, i, col) => [{ value: `${fmt(p[0], 1)} m E, ${fmt(p[1], 1)} m N`, color: col, dot: true }] }],
  });
  tables.survey = { csv: "photo_survey_mock_2026-10-15.csv", cols: ["east_m", "north_m", "mock_label", "mock_p_esca"], rows: () => D.survey };

  /* ---------- data views under each chart ---------- */
  function addData(box, id) {
    const tb = tables[id];
    if (!tb) return;
    const foot = document.createElement("div");
    foot.className = "th-foot";
    const rows = typeof tb.rows === "function" ? tb.rows() : tb.rows;
    if (tb.csv) {
      const a = document.createElement("a");
      a.textContent = `${tr("Download the data")} (CSV, ${rows.length})`;
      a.href = URL.createObjectURL(new Blob([[tb.cols.join(",")].concat(rows.map((r) => r.map((v) => (v === null ? "" : v)).join(","))).join("\n")], { type: "text/csv" }));
      a.download = tb.csv;
      foot.appendChild(a);
    } else {
      const det = document.createElement("details"), sm = document.createElement("summary");
      sm.textContent = tr("Show the numbers");
      det.appendChild(sm);
      const wrap = document.createElement("div"); wrap.className = "table-wrap";
      const table = document.createElement("table"); table.className = "data";
      const hr = table.createTHead().insertRow();
      for (const col of tb.cols) { const th = document.createElement("th"); th.textContent = tr(col); hr.appendChild(th); }
      const body = table.createTBody();
      for (const r of rows) { const row = body.insertRow(); for (const v of r) row.insertCell().textContent = typeof v === "number" ? fmt(v, String(v).split(".")[1]?.length || 0) : tr(v); }
      wrap.appendChild(table); det.appendChild(wrap); foot.appendChild(det);
    }
    box.after(foot);
  }
  document.querySelectorAll("[data-chart]").forEach((box) => {
    const fn = charts[box.dataset.chart];
    if (!fn) return;
    addData(box, box.dataset.chart);
    let last = 0;
    new ResizeObserver(() => {
      const w = Math.floor(box.clientWidth);
      if (w > 0 && Math.abs(w - last) > 2) { last = w; box.replaceChildren(); fn(box, w); }
    }).observe(box);
  });

  /* ---------- simulation gallery (segmented buttons) ---------- */
  document.querySelectorAll("[data-gallery]").forEach((wrap) => {
    const btns = [...wrap.querySelectorAll(".seg button")], panes = [...wrap.querySelectorAll("[data-pane]")];
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      panes.forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.show));
    }));
  });
})();

/* ---------- sections as tabs: one part at a time, the URL hash names the part ---------- */
(function () {
  const tabs = [...document.querySelectorAll(".th-tabs [data-tab]")];
  const panels = [...document.querySelectorAll("[data-panel]")];
  if (!tabs.length) return;
  const bar = document.querySelector(".th-tabs"), nav = document.querySelector(".nav");
  const setNavH = () => document.documentElement.style.setProperty("--th-navh", (nav ? nav.offsetHeight : 72) + "px");
  setNavH(); addEventListener("resize", setNavH);
  const ids = panels.map((p) => p.id);
  const owner = (hash) => {            // which panel a hash belongs to (a panel id, or an element inside one)
    const id = hash.replace(/^#/, "");
    if (ids.includes(id)) return { panel: id, target: null };
    const el = id && document.getElementById(id), p = el && el.closest("[data-panel]");
    return p ? { panel: p.id, target: el } : null;
  };
  function show(hash, scroll) {
    const o = owner(hash) || { panel: ids[0], target: null };
    panels.forEach((p) => (p.hidden = p.id !== o.panel));
    tabs.forEach((t) => { const on = t.dataset.tab === o.panel; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); if (on) t.scrollIntoView({ block: "nearest", inline: "nearest" }); });
    if (!scroll) return;
    requestAnimationFrame(() => {
      if (o.target) { o.target.scrollIntoView({ behavior: "smooth" }); return; }
      const top = bar.getBoundingClientRect().top + scrollY - (nav ? nav.offsetHeight : 0);
      if (scrollY > top) scrollTo({ top, behavior: "smooth" });
    });
  }
  document.addEventListener("click", (e) => {      // in-page links switch the tab instead of jumping
    const a = e.target.closest('a[href^="#"]');
    if (!a || !owner(a.getAttribute("href"))) return;
    e.preventDefault();
    history.pushState(null, "", a.getAttribute("href"));
    show(a.getAttribute("href"), true);
  });
  addEventListener("popstate", () => show(location.hash, true));
  // old links from the single-page version
  const legacy = { "#cases": "#problems", "#cad": "#hardware", "#status": "#overview-status" };
  if (legacy[location.hash]) history.replaceState(null, "", legacy[location.hash]);
  show(location.hash, !!location.hash && !ids.includes(location.hash.slice(1)));
})();
