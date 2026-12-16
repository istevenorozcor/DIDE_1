"use strict";
marco(2);
const q = new URLSearchParams(location.search);
const ESTADOS = {"Sin reporte": "e-sin", "En curso": "e-curso", "En riesgo": "e-riesgo", "Completada": "e-ok"};
const F = {resp: q.get("resp") || "", fuente: "", estado: "", txt: ""};
let ACT = [], REP = [], porAct = new Map(), sel = null, vistaRes = "act", orden = {c: "ultimo", d: -1}, soloCon = false;
const abiertos = new Set();
const fecha = iso => new Intl.DateTimeFormat("es-CO", {timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "medium"}).format(new Date(iso));
const chipEstado = e => `<span class="estado ${ESTADOS[e] || "e-sin"}">${esc(e)}</span>`;
const barra = v => `<div class="barra"><i style="width:${Math.max(0, Math.min(100, +v || 0))}%"></i></div>`;

$("main").innerHTML = `
<div class="filtros">
  <div class="campo"><span>Responsable</span><div class="chips" id="f-resp"></div></div>
  <div class="campo"><label for="f-fuente">Fuente</label><select id="f-fuente"><option value="">Todas</option><option value="PAA">PAA 2027</option><option value="PND">PND 2026-2030</option></select></div>
  <div class="campo"><label for="f-estado">Estado</label><select id="f-estado"><option value="">Todos</option>${Object.keys(ESTADOS).map(e => `<option>${e}</option>`).join("")}</select></div>
  <div class="campo" style="flex:1"><label for="f-txt">Buscar</label><input id="f-txt" type="search"></div>
  ${Reportes.remoto ? `<div class="campo"><label for="clave">Clave de equipo</label><input id="clave" type="password" autocomplete="off"></div>` : ""}
  <span class="modo ${Reportes.remoto ? "linea-on" : ""}">${Reportes.remoto ? "EN LÍNEA" : "MODO LOCAL"}</span>
  <button id="actualizar">Actualizar</button><small id="hora"></small>
</div>
<div class="msg" id="estado-red"></div>
<div class="kpis" id="kpis"></div>
<div class="dos">
  <div class="panel"><div class="cab"><h2>Actividades</h2></div><div class="lista" id="lista"></div></div>
  <div class="panel" id="detalle"><div id="ficha"></div><div id="zona-form"></div><div class="msg" id="msg" role="status"></div><div id="traza"></div></div>
</div>
<div class="panel" id="resumen">
  <div class="cab"><h2>Resumen de reportes</h2>
    <div class="chips"><button data-v="act" class="on">Por actividad</button><button data-v="cron">Cronología</button><button id="solo">Solo con reportes</button>
    <button id="x-filtro">Excel · filtro</button><button id="x-todo" class="btn prim">Excel · todo</button></div></div>
  <div id="tabla"></div>
</div>`;

function indexar() {
  porAct = new Map();
  [...REP].sort((a, b) => a.estampado.localeCompare(b.estampado)).forEach(r => (porAct.get(r.id_actividad) || porAct.set(r.id_actividad, []).get(r.id_actividad)).push(r));
}
const reportesDe = a => porAct.get(a.id) || [];
const ultimo = a => reportesDe(a).at(-1);
const estadoDe = a => ultimo(a)?.estado || "Sin reporte";
const avanceDe = a => +(ultimo(a)?.avance || 0);
const filtradas = () => ACT.filter(a => (!F.resp || a.resp.includes(F.resp)) && (!F.fuente || a.fuente === F.fuente) &&
  (!F.estado || estadoDe(a) === F.estado) && (!F.txt || norm(a.nombre + " " + a.respTxt + " " + reportesDe(a).map(r => r.nombre + " " + r.detalle).join(" ")).includes(norm(F.txt))));

/* Programación del PAA 2027 según la carga por trimestre */
function programado(a) {
  if (a.fuente !== "PAA") return null;
  const hoy = new Date(), t = hoy.getFullYear() < 2027 ? 0 : hoy.getFullYear() > 2027 ? 4 : Math.floor(hoy.getMonth() / 3) + 1;
  return {t, pct: Math.round(a.cargas.slice(0, t).reduce((x, y) => x + y, 0) * 100), actual: hoy.getFullYear() === 2027 ? t : 0};
}
const cargas = a => { const p = programado(a); return p ? `<div class="cargas">${a.cargas.map((c, i) => `<div class="${p.actual === i + 1 ? "act-t" : ""}">T${i + 1} · ${Math.round(c * 100)}%</div>`).join("")}</div>` : ""; };

function pintarResp() {
  const r = ORDEN_RESP.filter(x => ACT.some(a => a.resp.includes(x)));
  $("#f-resp").innerHTML = ["", ...r].map(x => `<button data-r="${x}" class="${F.resp === x ? "on" : ""}">${x || "Todos"} · ${x ? ACT.filter(a => a.resp.includes(x)).length : ACT.length}</button>`).join("");
}
function pintarKpis(l) {
  const n = e => l.filter(a => estadoDe(a) === e).length;
  $("#kpis").innerHTML = [[l.length, "Actividades"], [l.length - n("Sin reporte"), "Con reporte"], [n("Sin reporte"), "Sin reporte"], [n("En curso"), "En curso"],
    [n("En riesgo"), "En riesgo"], [n("Completada"), "Completadas"], [l.reduce((s, a) => s + reportesDe(a).length, 0), "Reportes"]]
    .map(([v, t]) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join("");
}
function pintarLista(l) {
  const pos = $("#lista").scrollTop;
  $("#lista").innerHTML = l.map(a => `<button type="button" class="act ${sel === a.id ? "sel" : ""}" data-id="${esc(a.id)}">
    <span class="fila"><span class="tag">${a.fuente === "PAA" ? "PAA 2027" : "PND · " + esc(a.sector)}</span><span class="tag">${esc(a.resp.join(" · "))}</span>${chipPrio(a.prio)}${chipEstado(estadoDe(a))}</span>
    <b style="text-align:left">${esc(a.nombre)}</b>${cargas(a)}
    <span class="fila" style="width:100%">${barra(avanceDe(a))}<small>${avanceDe(a)}% · ${reportesDe(a).length} reporte(s)</small></span></button>`).join("");
  $("#lista").scrollTop = pos;
}
const lineaTiempo = l => l.length ? `<ol class="linea">${[...l].reverse().map(r => `<li><small>${esc(fecha(r.estampado))} · ${esc(r.folio)}</small><div class="fila"><b>${esc(r.nombre)}</b><span class="tag">${esc(r.equipo)}</span>${chipEstado(r.estado)}<span class="tag">${+r.avance}%</span></div><p>${esc(r.detalle)}</p></li>`).join("")}</ol>` : '<p class="tag" style="display:inline-block;margin-top:8px">Sin reportes</p>';

function pintarFicha() {
  const a = ACT.find(x => x.id === sel);
  if (!a) { $("#ficha").innerHTML = "<h2>Reporte de avance</h2>"; $("#traza").innerHTML = ""; return; }
  const p = programado(a), u = ultimo(a);
  $("#ficha").innerHTML = `<div class="fila"><span class="tag">${a.fuente === "PAA" ? "PAA 2027" : "PND · " + esc(a.sector)}</span><span class="tag">${esc(a.respTxt || "Sin asignar")}</span>${chipPrio(a.prio)}${chipEstado(estadoDe(a))}</div>
    <h2 style="margin:8px 0">${esc(a.nombre)}</h2>
    ${a.fuente === "PND" ? `<small>${esc(a.eje)} · ${esc(a.tema)}${a.pagina !== "" ? " · p. " + esc(a.pagina) : ""}</small>` : cargas(a)}
    <div class="fila" style="margin-top:8px">${barra(avanceDe(a))}<b>${avanceDe(a)}%</b>${p ? `<span class="tag">Programado 2027: ${p.pct}%</span>` : ""}${u ? `<small>${esc(u.nombre)} · ${esc(fecha(u.estampado))}</small>` : ""}</div>`;
  $("#traza").innerHTML = `<h2 style="margin-top:14px">Trazabilidad · ${reportesDe(a).length}</h2>${lineaTiempo(reportesDe(a))}`;
}
function pintarForm() {
  const a = ACT.find(x => x.id === sel);
  if (!a) { $("#zona-form").innerHTML = ""; return; }
  const equipos = a.resp[0] === "Sin asignar" ? ORDEN_RESP.slice(0, 3) : a.resp;
  $("#zona-form").innerHTML = `<form class="reporte" id="form">
    <label class="campo"><span>Nombre</span><input name="nombre" required maxlength="80" autocomplete="name" value="${esc(Reportes.guardado("dide_nombre"))}"></label>
    <label class="campo"><span>Equipo responsable</span><select name="equipo">${equipos.map(e => `<option ${e === F.resp ? "selected" : ""}>${e}</option>`).join("")}</select></label>
    <label class="campo"><span>Estado</span><select name="estado">${Object.keys(ESTADOS).slice(1).map(e => `<option ${e === estadoDe(a) ? "selected" : ""}>${e}</option>`).join("")}</select></label>
    <label class="campo"><span>Avance % · <output name="v">${avanceDe(a)}</output></span><input type="range" name="avance" min="0" max="100" step="5" value="${avanceDe(a)}"></label>
    <label class="campo ancho"><span>Avance realizado</span><textarea name="detalle" required maxlength="4000"></textarea></label>
    <div class="ancho fila"><button type="submit" class="btn prim">Enviar</button></div></form>`;
}
function filaResumen(a) {
  const u = ultimo(a);
  return {a, nombre: a.nombre, fuente: a.fuente, resp: a.resp.join(" · "), estado: estadoDe(a), avance: avanceDe(a), n: reportesDe(a).length, ultimo: u?.estampado || "", quien: u?.nombre || ""};
}
function pintarTabla(l) {
  if (vistaRes === "cron") {
    const ids = new Map(l.map(a => [a.id, a]));
    const r = REP.filter(x => ids.has(x.id_actividad)).sort((a, b) => b.estampado.localeCompare(a.estampado));
    $("#tabla").innerHTML = `<div class="scroll" style="max-height:640px"><table><thead><tr><th>Estampado</th><th>Nombre</th><th>Equipo</th><th>Actividad</th><th>Estado</th><th>Avance</th><th>Detalle</th></tr></thead><tbody>${r.map(x => `<tr class="res" data-ir="${esc(x.id_actividad)}"><td style="white-space:nowrap">${esc(fecha(x.estampado))}</td><td>${esc(x.nombre)}</td><td>${esc(x.equipo)}</td><td>${esc(x.actividad)}</td><td>${chipEstado(x.estado)}</td><td>${+x.avance}%</td><td style="white-space:pre-line">${esc(x.detalle)}</td></tr>`).join("")}</tbody></table></div>`;
    return;
  }
  const cols = [["nombre", "Actividad"], ["fuente", "Fuente"], ["resp", "Responsable"], ["estado", "Estado"], ["avance", "Avance"], ["n", "Reportes"], ["ultimo", "Último estampado"], ["quien", "Persona"]];
  const filas = l.map(filaResumen).filter(f => !soloCon || f.n).sort((x, y) => (x[orden.c] > y[orden.c] ? 1 : x[orden.c] < y[orden.c] ? -1 : 0) * orden.d);
  $("#tabla").innerHTML = `<div class="scroll" style="max-height:640px"><table><thead><tr>${cols.map(([c, t]) => `<th data-o="${c}" tabindex="0" style="cursor:pointer">${t}${orden.c === c ? (orden.d > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>${filas.map(f => `
    <tr class="res" data-x="${esc(f.a.id)}" tabindex="0"><td>${abiertos.has(f.a.id) ? "▾" : "▸"} ${esc(f.nombre)}</td><td>${f.fuente}</td><td>${esc(f.resp)}</td><td>${chipEstado(f.estado)}</td>
    <td style="min-width:110px">${barra(f.avance)}<small>${f.avance}%</small></td><td><b>${f.n}</b></td><td>${f.ultimo ? esc(fecha(f.ultimo)) : "—"}</td><td>${esc(f.quien || "—")}</td></tr>
    ${abiertos.has(f.a.id) ? `<tr class="det"><td colspan="8">${lineaTiempo(reportesDe(f.a))}<button data-ir="${esc(f.a.id)}" style="margin-top:10px">Reportar</button></td></tr>` : ""}`).join("")}</tbody></table></div>`;
}
function pintar() { const l = filtradas(); pintarResp(); pintarKpis(l); pintarLista(l); pintarFicha(); pintarTabla(l); }

function excel(lista, nombre, reportes) {
  const ids = new Set(lista.map(a => a.id));
  const r = reportes || REP.filter(x => ids.has(x.id_actividad)).sort((a, b) => a.estampado.localeCompare(b.estampado));
  descargar(crearXlsx([
    {nombre: "Reportes", anchos: [20, 26, 10, 60, 18, 14, 22, 14, 10, 80, 16], filas: [["Folio", "Estampado (Bogotá)", "Fuente", "Actividad", "Responsable", "Equipo", "Nombre", "Estado", "Avance %", "Avance realizado", "ID actividad"],
      ...r.map(x => [x.folio, fecha(x.estampado), x.fuente, x.actividad, x.responsable, x.equipo, x.nombre, x.estado, +x.avance, x.detalle, x.id_actividad])]},
    {nombre: "Resumen", anchos: [70, 10, 18, 14, 10, 10, 26, 22], filas: [["Actividad", "Fuente", "Responsable", "Estado", "Avance %", "Reportes", "Último estampado", "Persona"],
      ...lista.map(filaResumen).map(f => [f.nombre, f.fuente, f.resp, f.estado, f.avance, f.n, f.ultimo ? fecha(f.ultimo) : "", f.quien])]}
  ]), nombre);
}
const hoyArchivo = () => new Date().toLocaleDateString("sv-SE", {timeZone: "America/Bogota"});

let cargando = false;
async function refrescar() {
  if (cargando) return; cargando = true;
  try {
    REP = await Reportes.listar(); indexar(); pintar();
    $("#hora").textContent = new Date().toLocaleTimeString("es-CO", {timeZone: "America/Bogota"});
    $("#estado-red").textContent = "";
  } catch (e) { $("#estado-red").textContent = "⚠ " + e.message; pintar(); }
  cargando = false;
}
function elegir(id, mover) {
  sel = id; $("#msg").textContent = ""; pintarForm(); pintar();
  if (mover) $("#detalle").scrollIntoView({behavior: "smooth"});
}
$("#f-resp").onclick = e => { const b = e.target.closest("[data-r]"); if (b) { F.resp = b.dataset.r; pintar(); } };
$("#f-fuente").onchange = e => { F.fuente = e.target.value; pintar(); };
$("#f-estado").onchange = e => { F.estado = e.target.value; pintar(); };
$("#f-txt").oninput = e => { F.txt = e.target.value; pintar(); };
$("#actualizar").onclick = refrescar;
if (Reportes.remoto) { $("#clave").value = Reportes.guardado("dide_clave"); $("#clave").onchange = e => { Reportes.guardar("dide_clave", e.target.value); refrescar().then(pintarForm); }; }
$("#lista").onclick = e => { const b = e.target.closest("[data-id]"); if (b) elegir(b.dataset.id, innerWidth < 900); };
$("#zona-form").addEventListener("input", e => { const f = e.target.form; if (!f) return; if (e.target.name === "avance") f.elements.v.value = e.target.value; });
$("#zona-form").addEventListener("change", e => { const f = e.target.form; if (e.target.name === "estado" && e.target.value === "Completada") f.elements.avance.value = f.elements.v.value = 100; });
$("#zona-form").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, a = ACT.find(x => x.id === sel), boton = f.querySelector("[type=submit]");
  const nombre = f.elements.nombre.value.trim(), detalle = f.elements.detalle.value.trim();
  if (!nombre || !detalle) return;
  boton.disabled = true; $("#msg").textContent = "Enviando…";
  try {
    const rep = await Reportes.crear({fuente: a.fuente, id_actividad: a.id, actividad: a.nombre, responsable: a.resp.join("; "), equipo: f.elements.equipo.value,
      nombre, estado: f.elements.estado.value, avance: +f.elements.avance.value, detalle});
    Reportes.guardar("dide_nombre", nombre);
    REP = [...REP.filter(x => x.folio !== rep.folio), rep]; indexar(); abiertos.add(a.id); pintarForm(); pintar();
    $("#msg").innerHTML = `✔ ${esc(rep.folio)} · ${esc(fecha(rep.estampado))} <button type="button" id="x-uno">Excel</button>`;
    $("#x-uno").onclick = () => excel([a], `Reporte_${rep.folio}.xlsx`, [rep]);
  } catch (err) { $("#msg").textContent = "⚠ " + err.message; boton.disabled = false; }
});
$("#resumen").addEventListener("click", e => {
  const v = e.target.closest("[data-v]"), o = e.target.closest("[data-o]"), ir = e.target.closest("[data-ir]"), x = e.target.closest("[data-x]");
  if (v) { vistaRes = v.dataset.v; $$("#resumen [data-v]").forEach(b => b.classList.toggle("on", b === v)); }
  else if (e.target.id === "solo") { soloCon = !soloCon; e.target.classList.toggle("on", soloCon); }
  else if (e.target.id === "x-todo") return excel(ACT, `Seguimiento_DIDE_${hoyArchivo()}.xlsx`);
  else if (e.target.id === "x-filtro") return excel(filtradas(), `Seguimiento_${F.resp || "filtro"}_${hoyArchivo()}.xlsx`);
  else if (o) orden = {c: o.dataset.o, d: orden.c === o.dataset.o ? -orden.d : 1};
  else if (ir) return elegir(ir.dataset.ir, true);
  else if (x) abiertos.has(x.dataset.x) ? abiertos.delete(x.dataset.x) : abiertos.add(x.dataset.x);
  else return;
  pintarTabla(filtradas());
});
$("#resumen").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-x],[data-o]")) e.target.click(); });

cargarDatos().then(async d => {
  ACT = [...d.paa, ...d.pnd];
  if (F.resp && !ACT.some(a => a.resp.includes(F.resp))) F.resp = "";
  sel = (ACT.find(a => !F.resp || a.resp.includes(F.resp)) || {}).id || null;
  await refrescar(); pintarForm();
  if (location.hash === "#resumen") $("#resumen").scrollIntoView();
  if (Reportes.remoto) setInterval(() => !document.hidden && refrescar(), 30000);
  addEventListener("storage", refrescar);
}).catch(errorCarga);
