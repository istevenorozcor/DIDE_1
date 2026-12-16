"use strict";
marco(3);
const q = new URLSearchParams(location.search);
const DATOS = window.INDICADORES || {indicadores: []};
let ver = q.get("ver") || "", desde = 2010, conPron = true, conIC = true;
const tablas = new Set();
const num = (v, d) => v.toLocaleString("es-CO", {maximumFractionDigits: d ?? (Math.abs(v) >= 1000 ? 0 : 2)});

function repositorio() {
  if (CONFIG.REPOSITORIO) return CONFIG.REPOSITORIO;
  if (!location.hostname.endsWith(".github.io")) return "";
  const u = location.hostname.split(".")[0], p = location.pathname.split("/").filter(Boolean)[0];
  return u + "/" + (p && !p.endsWith(".html") ? p : location.hostname);
}
function colab(id) {
  const propio = CONFIG.COLAB?.[id];
  if (propio && propio.startsWith("https://")) return propio;
  const r = repositorio();
  return r ? `https://colab.research.google.com/github/${r}/blob/main/Indicadores_Meta.ipynb` : "https://colab.research.google.com/#create=true";
}

$("main").innerHTML = `
<div class="filtros">
  <div class="campo"><span>Indicador</span><div class="chips" id="f-ind"></div></div>
  <div class="campo"><label for="desde">Desde</label><select id="desde">${[2000, 2005, 2010, 2015, 2019].map(a => `<option ${a === desde ? "selected" : ""}>${a}</option>`).join("")}</select></div>
  <div class="campo"><span>Series</span><div class="chips"><button id="b-p" class="on">Pronóstico</button><button id="b-ic" class="on">Intervalo 80%</button></div></div>
  <button id="b-x">Excel</button><a class="btn prim" id="b-colab" target="_blank" rel="noopener">Actualizar en Colab</a>
  <small>${DATOS.actualizado ? "Actualizado " + esc(DATOS.actualizado) : ""}</small>
</div>
<div class="graficas" id="graficas"></div>`;

function escala(min, max, n = 5) {
  const bruto = (max - min || 1) / n, pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map(m => m * pot).find(s => s >= bruto);
  const ini = Math.floor(min / paso) * paso, fin = Math.ceil(max / paso) * paso, t = [];
  for (let v = ini; v <= fin + paso / 2; v += paso) t.push(+v.toFixed(10));
  return t;
}
function grafica(i, W, H) {
  const h = i.historico.filter(d => d[0] >= desde), p = conPron ? i.pronostico : [];
  const vals = [...h.map(d => d[1]), ...p.flatMap(d => conIC ? [d[1], d[2], d[3]] : [d[1]]), ...(i.meta ? [i.meta.valor] : [])];
  const a0 = h[0][0], a1 = Math.max(h.at(-1)[0], p.at(-1)?.[0] || 0, i.meta?.anio || 0);
  const base = Math.min(...vals) < 0 || i.id === "pib" ? Math.min(...vals) : 0;
  const t = escala(base, Math.max(...vals)), y0 = t[0], y1 = t.at(-1), M = {l: 62, r: 46, t: 14, b: 26};
  const X = a => M.l + (a - a0) / (a1 - a0 || 1) * (W - M.l - M.r), Y = v => H - M.b - (v - y0) / (y1 - y0) * (H - M.t - M.b);
  const ruta = l => l.map((d, k) => (k ? "L" : "M") + X(d[0]) + "," + Y(d[1])).join("");
  const ult = h.at(-1), fin = p.at(-1);
  const salto = Math.max(1, Math.ceil((a1 - a0) / ((W - M.l - M.r) / 48)));
  let s = `<svg viewBox="0 0 ${W} ${H}" data-id="${i.id}" data-a0="${a0}" data-a1="${a1}" data-ml="${M.l}" data-mr="${M.r}" role="img" aria-label="${esc(i.nombre)}">`;
  s += t.map(v => `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 0 ? "#999" : "#E9E6E3"}"/><text x="${M.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#69717E">${num(v)}</text>`).join("");
  for (let a = a1; a >= a0; a -= salto) s += `<text x="${X(a)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#69717E">${a}</text>`;
  if (p.length && conIC) s += `<path d="${ruta([ult, ...p.map(d => [d[0], d[3]])])}${p.slice().reverse().map(d => "L" + X(d[0]) + "," + Y(d[2])).join("")}Z" fill="#ECB82B" opacity=".28"/>`;
  s += `<path d="${ruta(h)}" fill="none" stroke="#2D2E5A" stroke-width="2.5"/>` + h.map(d => `<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="3.5" fill="#2D2E5A"/>`).join("");
  if (p.length) s += `<path d="${ruta([ult, ...p])}" fill="none" stroke="#AB0029" stroke-width="2.5" stroke-dasharray="6 5"/>` + p.map(d => `<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="3.5" fill="#fff" stroke="#AB0029" stroke-width="2"/>`).join("") +
    `<text x="${X(fin[0]) + 6}" y="${Y(fin[1]) + 4}" font-size="11" font-weight="700" fill="#AB0029">${num(fin[1], fin[1] >= 1000 ? 0 : 2)}</text>`;
  if (i.meta) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(i.meta.valor)}" y2="${Y(i.meta.valor)}" stroke="#2E7D32" stroke-width="2" stroke-dasharray="3 4"/><circle cx="${X(i.meta.anio)}" cy="${Y(i.meta.valor)}" r="5" fill="#2E7D32"/><text x="${M.l + 6}" y="${Y(i.meta.valor) - 6}" font-size="12" font-weight="700" fill="#2E7D32">Meta ${i.meta.anio}: ${num(i.meta.valor)} · ${esc(i.meta.fuente || "")}</text>`;
  return s + `<line class="cursor" y1="${M.t}" y2="${H - M.b}" stroke="#2D2E5A" opacity="0"/></svg>`;
}
const filas = i => [...i.historico.filter(d => d[0] >= desde).map(d => [d[0], "Histórico", d[1], "", ""]), ...(conPron ? i.pronostico.map(d => [d[0], "Pronóstico", d[1], d[2], d[3]]) : [])];
function pintar() {
  const L = DATOS.indicadores.filter(i => !ver || i.id === ver);
  $("#f-ind").innerHTML = `<button data-i="" class="${ver ? "" : "on"}">Todos</button>` + DATOS.indicadores.map(i => `<button data-i="${esc(i.id)}" class="${ver === i.id ? "on" : ""}">${esc(i.nombre)}</button>`).join("");
  const g = $("#graficas"); g.classList.toggle("una", L.length === 1);
  const W = L.length === 1 ? Math.min(1400, Math.max(360, g.clientWidth - 34)) : innerWidth < 900 ? 420 : 640, H = L.length === 1 ? Math.min(480, W * .6) : W * .5;
  g.innerHTML = L.map(i => {
    const u = i.historico.at(-1), f = i.pronostico.at(-1);
    return `<div class="panel"><div class="cab"><h2>${esc(i.nombre)}</h2><div class="chips"><button data-t="${i.id}" class="${tablas.has(i.id) ? "on" : ""}">Tabla</button><a class="btn" href="${esc(colab(i.id))}" target="_blank" rel="noopener">Colab</a></div></div>
      <div class="cifra"><span>${u[0]}<b>${num(u[1])}</b></span><span>Pronóstico ${f[0]}<b style="color:var(--t-ro)">${num(f[1])}</b></span><span>Intervalo 80%<b>${num(f[2])} – ${num(f[3])}</b></span><span>Unidad<b>${esc(i.unidad)}</b></span></div>
      ${grafica(i, W, H)}
      <small>${esc(i.fuentes.join(" · "))}</small>
      ${tablas.has(i.id) ? `<div class="scroll" style="max-height:300px;margin-top:8px"><table><thead><tr><th>Año</th><th>Serie</th><th>Valor</th><th>Inferior</th><th>Superior</th></tr></thead><tbody>${filas(i).map(r => `<tr>${r.map((v, k) => `<td>${k > 1 && v !== "" ? num(v) : v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}</div>`;
  }).join("");
  $("#b-colab").href = colab(ver);
}
$("#f-ind").onclick = e => { const b = e.target.closest("[data-i]"); if (b) { ver = b.dataset.i; pintar(); } };
$("#desde").onchange = e => { desde = +e.target.value; pintar(); };
$("#b-p").onclick = e => { conPron = !conPron; e.target.classList.toggle("on", conPron); pintar(); };
$("#b-ic").onclick = e => { conIC = !conIC; e.target.classList.toggle("on", conIC); pintar(); };
$("#b-x").onclick = () => descargar(crearXlsx(DATOS.indicadores.filter(i => !ver || i.id === ver).map(i => ({
  nombre: i.nombre.replace(/[\\\/?*\[\]:]/g, "").slice(0, 31), anchos: [8, 14, 16, 16, 16], filas: [["Año", "Serie", i.unidad, "Inferior 80%", "Superior 80%"], ...filas(i)]}))), "Indicadores_Meta.xlsx");
$("#graficas").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { const id = b.dataset.t; tablas.has(id) ? tablas.delete(id) : tablas.add(id); pintar(); } };
$("#graficas").onpointermove = e => {
  $$("#graficas .cursor").forEach(c => c.setAttribute("opacity", 0));
  const s = e.target.closest("svg[data-id]");
  if (!s) return tip(e, "");
  const i = DATOS.indicadores.find(x => x.id === s.dataset.id), r = s.getBoundingClientRect(), vb = s.viewBox.baseVal;
  const x = (e.clientX - r.left) * vb.width / r.width, {a0, a1, ml, mr} = s.dataset;
  const a = Math.round(+a0 + (x - ml) / (vb.width - ml - mr) * (a1 - a0));
  const d = filas(i).find(f => f[0] === a);
  if (!d) return tip(e, "");
  const c = s.querySelector(".cursor"), cx = +ml + (a - a0) / (a1 - a0) * (vb.width - ml - mr);
  c.setAttribute("x1", cx); c.setAttribute("x2", cx); c.setAttribute("opacity", .35);
  tip(e, `${i.nombre}\n${d[0]} · ${d[1]}: ${num(d[2])} ${i.unidad}${d[3] !== "" ? `\n${num(d[3])} – ${num(d[4])}` : ""}`);
};
$("#graficas").onpointerleave = e => tip(e, "");
let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(pintar, 200); });
if (!DATOS.indicadores.some(i => i.id === ver)) ver = "";
pintar();
