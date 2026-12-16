"use strict";
marco(1);
const q = new URLSearchParams(location.search);
const F = {fuente: new Set(q.get("fuente") ? [q.get("fuente")] : ["PAA", "PND"]), resp: new Set(q.get("resp") ? [q.get("resp")] : []),
  prio: new Set(q.get("prio") ? [q.get("prio")] : []), eje: "", sector: "", tema: "", txt: "", nivel: "eje"};
let D, sel = null, verTabla = true, soloInc = false;

$("main").innerHTML = `
<div class="filtros" id="filtros"></div>
<div class="kpis" id="kpis"></div>
<div class="panel">
  <div class="cab"><h2>Red de relaciones</h2><div class="chips" id="seleccion"></div></div>
  <div class="red"><svg id="svg"></svg><div class="herr"><button id="mas" aria-label="Acercar">+</button><button id="menos" aria-label="Alejar">−</button><button id="centrar">Centrar</button></div></div>
  <div class="leyenda">Prioridad ${PRIOS.map(p => `<span><i class="punto" style="background:${COLOR_PRIO[p]}"></i> ${p}</span>`).join("")}<span class="grad"></span><span>○ Responsable</span><span>● PAA 2027</span><span>■ PND 2026-2030</span></div>
</div>
<div class="matrices" id="matrices"></div>
<div class="panel">
  <div class="cab"><h2>PND 2026-2030 · Completitud A–G</h2>
    <div class="chips"><button id="b-tabla" class="on">Tabla</button><button id="b-inc">Solo incompletas</button><button id="b-xls">Excel</button></div></div>
  <div id="tabla"></div>
</div>`;

const unicos = (arr, k) => { const m = new Map(); arr.forEach(x => m.has(norm(x[k])) || m.set(norm(x[k]), x[k])); return [...m.values()].sort((a, b) => a.localeCompare(b, "es")); };
function pintarFiltros() {
  const chips = (grupo, vals) => `<div class="chips">${vals.map(v => `<button data-g="${grupo}" data-v="${esc(v)}" class="${F[grupo].has(v) ? "on" : ""}">${grupo === "prio" ? `<i class="punto" style="background:${COLOR_PRIO[v]}"></i>` : ""}${esc(v === "PAA" ? "PAA 2027" : v === "PND" ? "PND 2026-2030" : v)}</button>`).join("")}</div>`;
  const select = (k, lista, todo) => `<select data-s="${k}"><option value="">${todo}</option>${lista.map(v => `<option ${F[k] === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
  const resp = ORDEN_RESP.filter(r => [...D.paa, ...D.pnd].some(x => x.resp.includes(r)));
  $("#filtros").innerHTML = `
    <div class="campo"><span>Fuente</span>${chips("fuente", ["PAA", "PND"])}</div>
    <div class="campo"><span>Responsable</span>${chips("resp", resp)}</div>
    <div class="campo"><span>Prioridad</span>${chips("prio", PRIOS)}</div>
    <div class="campo"><span>Eje PND</span>${select("eje", unicos(D.pnd, "eje"), "Todos")}</div>
    <div class="campo"><span>Sector</span>${select("sector", unicos(D.pnd, "sector"), "Todos")}</div>
    <div class="campo"><span>Tema</span>${select("tema", unicos(D.pnd.filter(x => !F.eje || x.eje === F.eje), "tema"), "Todos")}</div>
    <div class="campo"><span>Agrupar PND por</span><select data-s="nivel">${[["eje", "Eje"], ["tema", "Tema"], ["nombre", "Iniciativa"]].map(([v, t]) => `<option value="${v}" ${F.nivel === v ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="campo" style="flex:1"><label for="txt">Buscar</label><input id="txt" type="search" value="${esc(F.txt)}"></div>
    <button id="limpiar">Limpiar</button>`;
}
const pasaBase = x => F.fuente.has(x.fuente) && (!F.resp.size || x.resp.some(r => F.resp.has(r))) && (!F.prio.size || F.prio.has(x.prio)) &&
  (!F.txt || norm([x.nombre, x.eje, x.tema, x.texto, x.respTxt].join(" ")).includes(norm(F.txt)));
const filtrados = () => ({
  paa: D.paa.filter(pasaBase),
  pnd: D.pnd.filter(x => pasaBase(x) && (!F.eje || x.eje === F.eje) && (!F.sector || x.sector === F.sector) && (!F.tema || norm(x.tema) === norm(F.tema)))
});
const respVisibles = x => F.resp.size ? x.resp.filter(r => F.resp.has(r)) : x.resp;

/* ---------- Grafo ---------- */
function grafo() {
  const {paa, pnd} = filtrados(), nodos = new Map(), aristas = new Map();
  const nodo = (id, datos) => { if (!nodos.has(id)) nodos.set(id, {id, items: [], ...datos}); return nodos.get(id); };
  const unir = (n, r, x) => {
    const R = nodo("r:" + r, {tipo: "resp", txt: r}); R.items.push(x);
    const k = n.id + "|" + R.id + "|" + x.prio;
    if (!aristas.has(k)) aristas.set(k, {k, a: n, b: R, prio: x.prio, items: []});
    aristas.get(k).items.push(x);
  };
  for (const x of paa) { const n = nodo(x.id, {tipo: "paa", txt: x.nombre}); n.items.push(x); respVisibles(x).forEach(r => unir(n, r, x)); }
  for (const x of pnd) {
    const n = nodo(F.nivel === "nombre" ? x.id : F.nivel + ":" + norm(x[F.nivel]), {tipo: "pnd", txt: x[F.nivel]}); n.items.push(x);
    respVisibles(x).forEach(r => unir(n, r, x));
  }
  return {nodos: [...nodos.values()], aristas: [...aristas.values()]};
}
const promedio = items => { const v = items.map(x => PESO[x.prio]).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
const recorta = (s, n) => s.length > n ? s.slice(0, n - 1) + "…" : s;
/* reparte una etiqueta en máximo tres renglones */
function renglones(s, n) {
  const l = [""];
  for (const w of s.split(/\s+/)) {
    if (l.at(-1) && (l.at(-1) + " " + w).length > n) l.push(w); else l[l.length - 1] += (l.at(-1) ? " " : "") + w;
  }
  return l.length > 3 ? [l[0], l[1], recorta(l.slice(2).join(" "), n)] : l;
}
let vista = {x: 0, y: 0, k: 1}, G, ancho, alto;

/* Disposición en arco: PAA a la izquierda, responsables al centro, PND a la derecha */
function disponer() {
  ancho = Math.max(760, $("#svg").clientWidth || 1200);
  const de = t => G.nodos.filter(n => n.tipo === t);
  const resp = de("resp").sort((a, b) => ORDEN_RESP.indexOf(a.txt) - ORDEN_RESP.indexOf(b.txt));
  const afin = n => { const rs = n.items.flatMap(x => respVisibles(x)).map(r => ORDEN_RESP.indexOf(r)); return rs.reduce((a, b) => a + b, 0) / (rs.length || 1); };
  const lados = [de("paa"), de("pnd")].map(l => l.sort((a, b) => afin(a) - afin(b)));
  const paso = 50;
  alto = Math.max(520, Math.max(...lados.map(l => l.length)) * paso + 60);
  lados.forEach((l, lado) => l.forEach((n, i) => {
    const h = l.length * Math.max(paso, Math.min(70, (alto - 60) / l.length));
    n.y = alto / 2 - h / 2 + (i + .5) * h / l.length;
    const curva = Math.cos((n.y - alto / 2) / alto * 2.2);
    n.x = ancho / 2 + (lado ? 1 : -1) * ancho * (.07 + .07 * curva);
    n.lado = lado ? 1 : -1;
  }));
  resp.forEach((n, i) => { n.x = ancho / 2; n.y = alto * (i + 1) / (resp.length + 1); n.lado = 0; });
}
function trazo(e, i, n) {
  const {a, b} = e, mx = (a.x + b.x) / 2, des = (i - (n - 1) / 2) * 9;
  return `M${a.x},${a.y} C${mx},${a.y + des} ${mx},${b.y + des} ${b.x},${b.y}`;
}
const coincide = x => !sel || sel.f(x);
function dibujar(reubicar = true) {
  G = G && !reubicar ? G : grafo();
  if (reubicar) { disponer(); vista = {x: 0, y: 0, k: 1}; }
  const pares = {};
  G.aristas.forEach(e => { const k = e.a.id + e.b.id; (pares[k] ||= []).push(e); });
  const aristas = Object.values(pares).flatMap(l => l.map((e, i) => ({e, d: trazo(e, i, l.length)})));
  const svg = $("#svg");
  svg.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);
  svg.style.height = Math.min(alto, 1100) + "px";
  svg.innerHTML = `<g id="mundo">
    ${aristas.map(({e, d}) => `<path class="arista ${e.items.some(coincide) ? "" : "tenue"}" data-e="${esc(e.k)}" d="${d}" stroke="${e.prio ? COLOR_PRIO[e.prio] : "#999"}" stroke-width="${1.5 + Math.sqrt(e.items.length) * 1.6}"/>`).join("")}
    ${G.nodos.map(n => {
      const cls = `nodo ${n.items.some(coincide) ? "" : "tenue"}`;
      if (n.tipo === "resp") return `<g class="${cls}" data-n="${esc(n.id)}" tabindex="0" transform="translate(${n.x},${n.y})"><circle r="34" fill="#fff" stroke="#2D2E5A" stroke-width="5"/><text text-anchor="middle" dy="1" style="font-weight:800;stroke:#fff">${esc(recorta(n.txt, 12).replace("Sin asignar", "S/A"))}</text><text text-anchor="middle" dy="17" style="font-size:11px;stroke:#fff">${n.items.length}</text></g>`;
      const color = calor(promedio(n.items)), r = 8 + Math.min(8, Math.sqrt(n.items.length - 1) * 2.5);
      const forma = n.tipo === "paa" ? `<circle r="${r}" fill="${color}" stroke="#2D2E5A" stroke-width="1.5"/>` : `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="3" fill="${color}" stroke="#2D2E5A" stroke-width="1.5"/>`;
      const extra = n.items.length > 1 ? ` (${n.items.length})` : "";
      const espacio = (n.lado < 0 ? n.x : ancho - n.x) - r - 14;
      const L = renglones(n.txt + extra, Math.max(18, Math.floor(espacio / 6.7))), tx = n.lado * (r + 7);
      return `<g class="${cls}" data-n="${esc(n.id)}" tabindex="0" transform="translate(${n.x},${n.y})">${forma}<text text-anchor="${n.lado < 0 ? "end" : "start"}">${L.map((t, i) => `<tspan x="${tx}" y="${4 + (i - (L.length - 1) / 2) * 14}">${esc(t)}</tspan>`).join("")}</text></g>`;
    }).join("")}</g>`;
  transformar();
}
const transformar = () => $("#mundo")?.setAttribute("transform", `translate(${vista.x},${vista.y}) scale(${vista.k})`);
const nodoDe = id => G.nodos.find(n => n.id === id), aristaDe = k => G.aristas.find(e => e.k === k);

function seleccionar(nueva) {
  sel = sel && nueva && sel.id === nueva.id ? null : nueva;
  dibujar(false); pintarSeleccion(); matrices(); tabla();
}
function selNodo(n) {
  const ids = new Set(n.items.map(x => x.id));
  seleccionar({id: n.id, rotulo: n.tipo === "resp" ? "Responsable: " + n.txt : n.txt,
    f: n.tipo === "resp" ? x => x.resp.includes(n.txt) : x => ids.has(x.id),
    /* un producto PAA se relaciona con el PND a través de sus responsables */
    enPND: n.tipo === "paa" ? x => x.resp.some(r => n.items[0].resp.includes(r)) : null});
}
function pintarSeleccion() {
  $("#seleccion").innerHTML = sel ? `<button class="on" id="quitar">${esc(recorta(sel.rotulo, 80))}${sel.enPND ? " → Responsables" : ""} ✕</button>` : "";
}
const svg = $("#svg");
let arrastre = null;
const punto = ev => { const m = svg.getScreenCTM().inverse(); return new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); };
svg.addEventListener("pointerdown", ev => {
  const p = punto(ev), g = ev.target.closest("[data-n]"), e = ev.target.closest("[data-e]");
  arrastre = {p, n: g && nodoDe(g.dataset.n), e: e && aristaDe(e.dataset.e), v: {...vista}, movido: false};
  if (arrastre.n) arrastre.o = {x: arrastre.n.x, y: arrastre.n.y};
  svg.setPointerCapture(ev.pointerId);
});
svg.addEventListener("pointermove", ev => {
  if (arrastre) {
    const p = punto(ev), dx = p.x - arrastre.p.x, dy = p.y - arrastre.p.y;
    if (Math.hypot(dx, dy) < 4 && !arrastre.movido) return;
    arrastre.movido = true; tip(ev, "");
    if (arrastre.n) { arrastre.n.x = arrastre.o.x + dx / vista.k; arrastre.n.y = arrastre.o.y + dy / vista.k; dibujar(false); }
    else { vista.x = arrastre.v.x + dx; vista.y = arrastre.v.y + dy; transformar(); }
    return;
  }
  const g = ev.target.closest("[data-n]"), e = ev.target.closest("[data-e]");
  let t = "";
  const cuenta = items => PRIOS.map(p => [p, items.filter(x => x.prio === p).length]).filter(c => c[1]).map(c => c.join(": ")).join(" · ");
  if (g) { const n = nodoDe(g.dataset.n); t = `${n.txt}\n${n.tipo === "paa" ? "Responsable: " + n.items[0].respTxt + "\n" : ""}${cuenta(n.items)}`; }
  else if (e) { const a = aristaDe(e.dataset.e); t = `${a.a.txt}\n↔ ${a.b.txt}\nPrioridad ${a.prio || "—"} · ${a.items.length}`; }
  tip(ev, t);
});
svg.addEventListener("pointerup", () => {
  const a = arrastre; arrastre = null;
  if (!a || a.movido) return;
  if (a.n) selNodo(a.n);
  else if (a.e) { const ids = new Set(a.e.items.map(x => x.id)); seleccionar({id: a.e.k, rotulo: `${a.e.a.txt} ↔ ${a.e.b.txt} · ${a.e.prio || "—"}`, f: x => ids.has(x.id), enPND: a.e.a.tipo === "paa" ? x => x.resp.includes(a.e.b.txt) : null}); }
  else if (sel) seleccionar(null);
});
svg.addEventListener("pointerleave", ev => tip(ev, ""));
svg.addEventListener("keydown", ev => { const g = ev.target.closest("[data-n]"); if (g && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); selNodo(nodoDe(g.dataset.n)); } });
const zoom = f => { const k = Math.min(3, Math.max(.5, vista.k * f)); vista.x += (vista.k - k) * ancho / 2; vista.y += (vista.k - k) * Math.min(alto, 1100) / 2; vista.k = k; transformar(); };
$("#mas").onclick = () => zoom(1.25); $("#menos").onclick = () => zoom(.8); $("#centrar").onclick = () => dibujar(true);

/* ---------- Matrices de calor (agregación de ambos archivos) ---------- */
function matriz(titulo, filas, cols, items, deFila, deCol, color, clave) {
  return `<div class="panel"><div class="cab"><h2>${titulo}</h2></div><div class="scroll"><table class="matriz"><thead><tr><th></th>${cols.map(c => `<th>${esc(c.t)}</th>`).join("")}<th>Total</th></tr></thead><tbody>` +
    filas.map(f => {
      const tot = items.filter(x => deFila(x, f));
      return `<tr><td>${esc(f)}</td>` + cols.map(c => {
        const l = tot.filter(x => deCol(x, c)), id = `${clave}|${f}|${c.k}`, bg = l.length ? color(l, c) : "#F4F2F0";
        const oscuro = l.length && (c.k === "Alta" || (!PESO[c.k] && promedio(l) > 2.4));
        return `<td data-m="${esc(id)}" class="${sel?.id === id ? "sel" : ""}" style="background:${bg};color:${oscuro ? "#fff" : "#111"}">${l.length || ""}</td>`;
      }).join("") + `<td style="cursor:default">${tot.length}</td></tr>`;
    }).join("") + "</tbody></table></div></div>";
}
let celdas = {};
function matrices() {
  const {paa, pnd} = filtrados(), todos = [...paa, ...pnd];
  const resp = ORDEN_RESP.filter(r => todos.some(x => respVisibles(x).includes(r)));
  celdas = {};
  const registrar = (clave, filas, cols, items, deFila, deCol, rot) => filas.forEach(f => cols.forEach(c => {
    const ids = new Set(items.filter(x => deFila(x, f) && deCol(x, c)).map(x => x.id));
    celdas[`${clave}|${f}|${c.k}`] = {id: `${clave}|${f}|${c.k}`, rotulo: `${f} · ${rot(c)}`, f: x => ids.has(x.id), enPND: null};
  }));
  let html = "";
  const fr = (x, r) => respVisibles(x).includes(r);
  /* Responsable × Prioridad por fuente */
  for (const fuente of ["PAA", "PND"].filter(f => F.fuente.has(f))) {
    const items = fuente === "PAA" ? paa : pnd, cols = PRIOS.map(p => ({k: p, t: p}));
    html += matriz(`${fuente === "PAA" ? "PAA 2027" : "PND 2026-2030"} · Responsable × Prioridad`, resp.filter(r => items.some(x => fr(x, r))), cols, items, fr, (x, c) => x.prio === c.k, (l, c) => COLOR_PRIO[c.k], "rp" + fuente);
    registrar("rp" + fuente, resp, cols, items, fr, (x, c) => x.prio === c.k, c => fuente + " " + c.k);
  }
  /* Eje × Responsable (color = prioridad promedio) */
  if (F.fuente.has("PND")) {
    const ejes = unicos(pnd, "eje"), cols = resp.map(r => ({k: r, t: r}));
    html += matriz("Eje PND × Responsable", ejes, cols, pnd, (x, f) => x.eje === f, (x, c) => fr(x, c.k), l => calor(promedio(l)), "er");
    registrar("er", ejes, cols, pnd, (x, f) => x.eje === f, (x, c) => fr(x, c.k), c => c.k);
  }
  /* Responsable × Fuente: agregación conjunta */
  const cf = ["PAA", "PND"].filter(f => F.fuente.has(f)).map(f => ({k: f, t: f}));
  html += matriz("PAA + PND × Responsable", resp, cf, todos, fr, (x, c) => x.fuente === c.k, l => calor(promedio(l)), "rf");
  registrar("rf", resp, cf, todos, fr, (x, c) => x.fuente === c.k, c => c.k);
  $("#matrices").innerHTML = html;
}
$("#matrices").addEventListener("click", e => { const td = e.target.closest("[data-m]"); if (td && td.textContent) seleccionar(celdas[td.dataset.m]); });

/* ---------- Tabla de completitud A–G ---------- */
const vacio = v => v === "" || v === undefined || v === null;
function filasTabla() {
  let l = filtrados().pnd;
  if (sel) l = l.filter(sel.enPND || sel.f);
  if (soloInc) l = l.filter(x => x.val.some(vacio));
  return l;
}
function tabla() {
  const l = filasTabla(), {paa} = filtrados();
  const vis = sel ? [...paa.filter(sel.f), ...filtrados().pnd.filter(sel.enPND || sel.f)] : [...paa, ...filtrados().pnd];
  const llenas = l.reduce((s, x) => s + x.val.filter(v => !vacio(v)).length, 0);
  const pct = l.length ? (llenas / (l.length * 7) * 100) : 0;
  $("#kpis").innerHTML = [[vis.filter(x => x.fuente === "PAA").length, "Productos PAA 2027"], [vis.filter(x => x.fuente === "PND").length, "Iniciativas PND"],
    ...PRIOS.map(p => [vis.filter(x => x.prio === p).length, "Prioridad " + p]), [l.length ? (Math.floor(pct * 10) / 10).toLocaleString("es-CO") + "%" : "—", "Completitud PND A–G"]]
    .map(([v, t]) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join("");
  $("#tabla").hidden = !verTabla;
  const cab = D.cabPND.map((c, i) => {
    const n = l.filter(x => !vacio(x.val[i])).length, p = l.length ? Math.floor(n / l.length * 100) : 0;
    return `<th>${"ABCDEFG"[i]} · ${esc(c)}<span class="completo">${n}/${l.length} · ${p}%<span class="barra" style="display:block"><i style="width:${p}%"></i></span></span></th>`;
  }).join("");
  $("#tabla").innerHTML = `<div class="scroll" style="max-height:620px"><table><thead><tr>${cab}</tr></thead><tbody>${l.map(x => `<tr>${x.val.map((v, i) =>
    vacio(v) ? '<td class="vacio">—</td>' : i === 3 ? `<td><div class="texto" tabindex="0">${esc(v)}</div></td>` : i === 6 ? `<td>${chipPrio(x.prio)}</td>` : `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
$("#tabla").addEventListener("click", e => e.target.closest(".texto")?.classList.toggle("abierto"));
$("#tabla").addEventListener("keydown", e => { if (e.key === "Enter") e.target.closest(".texto")?.classList.toggle("abierto"); });

function todo() { sel = null; pintarSeleccion(); dibujar(true); matrices(); tabla(); }
$("#filtros").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "limpiar") Object.assign(F, {fuente: new Set(["PAA", "PND"]), resp: new Set(), prio: new Set(), eje: "", sector: "", tema: "", txt: "", nivel: "eje"});
  else {
    const s = F[b.dataset.g], v = b.dataset.v;
    s.has(v) ? s.delete(v) : s.add(v);
    if (b.dataset.g === "fuente" && !s.size) s.add(v === "PAA" ? "PND" : "PAA");
  }
  pintarFiltros(); todo();
});
$("#filtros").addEventListener("change", e => { const k = e.target.dataset.s; if (!k) return; F[k] = e.target.value; if (k === "eje") F.tema = ""; pintarFiltros(); todo(); });
$("#filtros").addEventListener("input", e => { if (e.target.id === "txt") { F.txt = e.target.value; todo(); } });
$("#seleccion").addEventListener("click", () => seleccionar(null));
$("#b-tabla").onclick = e => { verTabla = !verTabla; e.target.classList.toggle("on", verTabla); $("#tabla").hidden = !verTabla; };
$("#b-inc").onclick = e => { soloInc = !soloInc; e.target.classList.toggle("on", soloInc); tabla(); };
$("#b-xls").onclick = () => descargar(crearXlsx([{nombre: "PND", anchos: [30, 30, 9, 90, 40, 16, 12],
  filas: [D.cabPND, ...filasTabla().map(x => x.val)]}]), "PND_seleccion.xlsx");
let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => D && (dibujar(true)), 200); });
cargarDatos().then(d => { D = d; pintarFiltros(); todo(); }).catch(errorCarga);
