"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const ORDEN_RESP = ["SCTI", "SDP", "DIDE", "Sin asignar"];
const PRIOS = ["Alta", "Media", "Baja"];
const PESO = {Alta: 3, Media: 2, Baja: 1};
const COLOR_PRIO = {Alta: "#AB0029", Media: "#ECB82B", Baja: "#F7E6A8"};
const clasePrio = p => "p-" + (p ? p.toLowerCase() : "na");
const chipPrio = p => `<span class="prio ${clasePrio(p)}">${esc(p || "—")}</span>`;
/* color del mapa de calor para un promedio entre 1 (Baja) y 3 (Alta) */
function calor(v) {
  if (!v) return "#D9D6D3";
  const P = [[247,230,168],[236,184,43],[171,0,41]], t = Math.min(2, Math.max(0, v - 1)), i = Math.min(1, Math.floor(t)), f = t - i;
  return "rgb(" + P[i].map((c, k) => Math.round(c + (P[i + 1][k] - c) * f)).join(",") + ")";
}

/* ---------- Lectura de .xlsx en el navegador ---------- */
async function descomprimir(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), td = new TextDecoder();
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("xlsx no válido");
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  const archivos = {};
  for (let i = 0; i < n; i++) {
    const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true),
      lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
    const nombre = td.decode(u.subarray(p + 46, p + 46 + ln));
    const ini = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
    archivos[nombre] = {met, datos: u.subarray(ini, ini + tam)};
    p += 46 + ln + lx + lc;
  }
  return async nombre => {
    const a = archivos[nombre];
    if (!a) return null;
    if (a.met === 0) return td.decode(a.datos);
    return new Response(new Blob([a.datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  };
}
async function leerXlsx(buf) {
  const leer = await descomprimir(buf), xml = t => new DOMParser().parseFromString(t, "application/xml");
  const tags = (d, t) => [...d.getElementsByTagNameNS("*", t)];
  const ss = await leer("xl/sharedStrings.xml");
  const textos = ss ? tags(xml(ss), "si").map(si => tags(si, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join("")) : [];
  const rels = {};
  tags(xml(await leer("xl/_rels/workbook.xml.rels")), "Relationship").forEach(r => rels[r.getAttribute("Id")] = r.getAttribute("Target"));
  const hojas = [];
  for (const h of tags(xml(await leer("xl/workbook.xml")), "sheet")) {
    if ((h.getAttribute("state") || "visible") !== "visible") continue;
    let destino = rels[h.getAttribute("r:id")].replace(/^\//, "");
    if (!destino.startsWith("xl/")) destino = "xl/" + destino;
    const filas = [];
    for (const row of tags(xml(await leer(destino)), "row")) {
      const f = [];
      for (const c of tags(row, "c")) {
        let col = 0;
        for (const ch of c.getAttribute("r").replace(/\d/g, "")) col = col * 26 + ch.charCodeAt(0) - 64;
        const tipo = c.getAttribute("t"), v = tags(c, "v")[0]?.textContent;
        let val = "";
        if (tipo === "s") val = textos[+v];
        else if (tipo === "inlineStr") val = tags(c, "t").map(t => t.textContent).join("");
        else if (v !== undefined) val = tipo === "str" || tipo === "e" ? v : +v;
        f[col - 1] = typeof val === "string" ? val.trim() : val;
      }
      if (f.some(x => x !== undefined && x !== "")) filas.push(f);
    }
    hojas.push({nombre: h.getAttribute("name"), filas});
  }
  return hojas;
}

/* ---------- Modelo de datos ---------- */
const hash = s => { let h = 2166136261; for (const c of norm(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };
const responsables = t => { const r = String(t || "").split(/[;,\/]/).map(x => x.trim().toUpperCase()).filter(Boolean); return r.length ? r : ["Sin asignar"]; };
const prioridad = t => PRIOS.find(p => norm(p) === norm(t)) || "";
function columnas(filas) {
  const cab = filas[0].map(norm);
  return nombre => cab.findIndex(c => c && c.startsWith(norm(nombre)));
}
function modeloPAA(hojas) {
  const f = hojas[0].filas, c = columnas(f), usados = {};
  return f.slice(1).filter(r => r[c("producto")]).map((r, i) => {
    const nombre = r[c("producto")];
    let id = "PAA-" + hash(nombre); usados[id] = (usados[id] || 0) + 1; if (usados[id] > 1) id += "-" + usados[id];
    return {id, fuente: "PAA", n: i + 1, nombre, resp: responsables(r[c("responsable")]), respTxt: r[c("responsable")] || "",
      prio: prioridad(r[c("prioridad")]), cargas: [1, 2, 3, 4].map(t => +r[c("carga t" + t)] || 0)};
  });
}
function modeloPND(hojas) {
  const out = [], usados = {};
  let cabeceras = null;
  for (const h of hojas) {
    if (!h.filas.length) continue;
    const c = columnas(h.filas);
    if (c("eje") < 0 || c("responsable") < 0) continue;
    cabeceras ||= h.filas[0].slice(0, 7);
    const idx = ["eje", "tema", "pagina", "texto", "iniciativa", "responsable", "prioridad"].map(c);
    for (const r of h.filas.slice(1)) {
      const val = idx.map(i => r[i] === undefined ? "" : r[i]);
      if (val.every(x => x === "")) continue;
      const [eje, tema, pagina, texto, iniciativa, resp, prio] = val;
      let id = "PND-" + hash(h.nombre + "|" + iniciativa + "|" + pagina + "|" + String(texto).slice(0, 80));
      usados[id] = (usados[id] || 0) + 1; if (usados[id] > 1) id += "-" + usados[id];
      out.push({id, fuente: "PND", sector: h.nombre, val, eje: eje || "Sin eje", tema: tema || "Sin tema", pagina, texto,
        nombre: iniciativa || "Sin iniciativa", resp: responsables(resp), respTxt: resp, prio: prioridad(prio)});
    }
  }
  return {filas: out, cabeceras};
}
/* Carga ambos libros. Si el navegador no permite leerlos (apertura local) pide seleccionarlos. */
async function cargarDatos() {
  const archivos = [CONFIG.ARCHIVO_PAA, CONFIG.ARCHIVO_PND];
  let bufs;
  try {
    bufs = await Promise.all(archivos.map(async a => {
      const r = await fetch(a, {cache: "no-store"});
      if (!r.ok) throw new Error(a);
      return r.arrayBuffer();
    }));
  } catch (e) {
    bufs = await new Promise(ok => {
      const d = document.createElement("div"); d.className = "aviso";
      d.innerHTML = archivos.map(a => `<label class="campo"><span>${esc(a)}</span><input type="file" accept=".xlsx"></label>`).join("");
      $("main").prepend(d);
      const ins = $$("input", d);
      d.onchange = async () => { if (ins.every(i => i.files[0])) { d.remove(); ok(await Promise.all(ins.map(i => i.files[0].arrayBuffer()))); } };
    });
  }
  const [hp, hn] = await Promise.all(bufs.map(leerXlsx));
  const pnd = modeloPND(hn);
  return {paa: modeloPAA(hp), pnd: pnd.filas, cabPND: pnd.cabeceras};
}

/* ---------- Escritura de .xlsx ---------- */
const CRC = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function zip(archivos) {
  const te = new TextEncoder(), partes = [], central = [];
  let pos = 0;
  const bloque = n => { const b = new Uint8Array(n); return [b, new DataView(b.buffer)]; };
  for (const [nombre, txt] of archivos) {
    const nb = te.encode(nombre), d = te.encode(txt);
    let c = 0xFFFFFFFF; for (const x of d) c = CRC[(c ^ x) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
    const [h, v] = bloque(30);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 33, true);
    v.setUint32(14, c, true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, nb.length, true);
    const [h2, v2] = bloque(46);
    v2.setUint32(0, 0x02014b50, true); v2.setUint16(4, 20, true); v2.setUint16(6, 20, true); v2.setUint16(8, 0x800, true); v2.setUint16(14, 33, true);
    v2.setUint32(16, c, true); v2.setUint32(20, d.length, true); v2.setUint32(24, d.length, true); v2.setUint16(28, nb.length, true); v2.setUint32(42, pos, true);
    partes.push(h, nb, d); central.push(h2, nb); pos += 30 + nb.length + d.length;
  }
  const tam = central.reduce((s, x) => s + x.length, 0), [f, v] = bloque(22);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, archivos.length, true); v.setUint16(10, archivos.length, true);
  v.setUint32(12, tam, true); v.setUint32(16, pos, true);
  return new Blob([...partes, ...central, f], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
/* hojas: [{nombre, anchos:[], filas:[[...]]}] ; la primera fila es el encabezado */
function crearXlsx(hojas) {
  const x = s => esc(String(s).replace(/[^\t\n\r\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, "").slice(0, 32000));
  const col = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + i % 26);
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const archivos = [
    ["[Content_Types].xml", cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>"],
    ["_rels/.rels", cab + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", cab + `<workbook ${ns} xmlns:r="${rel}"><sheets>` + hojas.map((h, i) => `<sheet name="${x(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"],
    ["xl/_rels/workbook.xml.rels", cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
      `<Relationship Id="rId${hojas.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", cab + `<styleSheet ${ns}><fonts count="2"><font><sz val="10"/><name val="Aptos"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2D2E5A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]
  ];
  hojas.forEach((h, i) => {
    const filas = h.filas.map((f, r) => `<row r="${r + 1}">` + f.map((v, c) => {
      const ref = col(c) + (r + 1), s = r ? 2 : 1;
      return typeof v === "number" ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v ?? "")}</t></is></c>`;
    }).join("") + "</row>").join("");
    archivos.push([`xl/worksheets/sheet${i + 1}.xml`, cab + `<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="13"/><cols>` +
      h.anchos.map((a, c) => `<col min="${c + 1}" max="${c + 1}" width="${a}" customWidth="1"/>`).join("") +
      `</cols><sheetData>${filas}</sheetData><autoFilter ref="A1:${col(h.filas[0].length - 1)}${h.filas.length}"/></worksheet>`]);
  });
  return zip(archivos);
}
function descargar(blob, nombre) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Interfaz común ---------- */
const SECCIONES = [["index.html", "Inicio"], ["compromisos.html", "Compromisos DIDE PND 2026-2030 y PAA 2027"], ["seguimiento.html", "Herramienta de Seguimiento"], ["indicadores.html", "Indicadores Meta"]];
function marco(actual) {
  document.body.insertAdjacentHTML("afterbegin",
    `<header><div><h1>${SECCIONES[actual][1]}</h1><div class="tricolor"></div></div><a href="index.html"><img src="logo_dnp.png" alt="DNP"></a></header>
     <nav>${SECCIONES.map((s, i) => `<a class="btn ${i === actual ? "on" : ""}" href="${s[0]}">${s[1]}</a>`).join("")}</nav>`);
  document.body.insertAdjacentHTML("beforeend", '<footer><div class="tricolor"></div></footer>');
}
let tipEl;
function tip(ev, texto) {
  tipEl ||= document.body.appendChild(Object.assign(document.createElement("div"), {className: "tip"}));
  tipEl.hidden = !texto;
  if (!texto) return;
  tipEl.textContent = texto;
  const r = tipEl.getBoundingClientRect();
  tipEl.style.left = Math.max(8, Math.min(ev.clientX + 14, innerWidth - r.width - 8)) + "px";
  tipEl.style.top = Math.max(8, Math.min(ev.clientY + 14, innerHeight - r.height - 8)) + "px";
}
function errorCarga(e) { console.error(e); $("main").insertAdjacentHTML("afterbegin", `<div class="aviso">${esc(e.message || e)}</div>`); }
