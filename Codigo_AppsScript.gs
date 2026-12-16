/** Backend de reportes (Google Sheets). Pegar en: Hoja de cálculo > Extensiones > Apps Script.
 *  La clave NO va en este archivo: Configuración del proyecto > Propiedades de secuencia de comandos > CLAVE */
const HOJA = 'Reportes';
const CAMPOS = ['folio', 'estampado', 'fecha_bogota', 'fuente', 'id_actividad', 'actividad', 'responsable', 'equipo', 'nombre', 'estado', 'avance', 'detalle'];

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave || p.clave !== clave) return responder({ok: false, error: 'Clave incorrecta'});
    if (p.accion === 'listar') return responder({ok: true, reportes: leer()});
    if (p.accion === 'crear') return responder({ok: true, reporte: crear(p.reporte || {})});
    return responder({ok: false, error: 'Acción no válida'});
  } catch (err) {
    return responder({ok: false, error: String(err.message || err)});
  }
}
function responder(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function hoja() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let h = libro.getSheetByName(HOJA);
  if (!h) {
    h = libro.insertSheet(HOJA);
    h.appendRow(CAMPOS);
    h.setFrozenRows(1);
  }
  return h;
}
function leer() {
  return hoja().getDataRange().getValues().slice(1).map(function (fila) {
    const o = {};
    CAMPOS.forEach(function (c, i) { o[c] = c === 'avance' ? Number(fila[i]) : String(fila[i]); });
    return o;
  });
}
function crear(r) {
  if (!String(r.nombre || '').trim() || !String(r.detalle || '').trim() || !r.id_actividad) throw new Error('Reporte incompleto');
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const ahora = new Date(); // estampado cronológico del servidor
    r.folio = 'R-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    r.estampado = ahora.toISOString();
    r.fecha_bogota = Utilities.formatDate(ahora, 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
    r.avance = Math.max(0, Math.min(100, Number(r.avance) || 0));
    const h = hoja();
    const fila = CAMPOS.map(function (c) {
      if (c === 'avance') return r.avance;
      const s = String(r[c] === undefined ? '' : r[c]).slice(0, 4000);
      return "'" + s; // siempre texto: evita fórmulas y conversiones automáticas
    });
    h.appendRow(fila);
    SpreadsheetApp.flush();
    return r;
  } finally {
    candado.releaseLock();
  }
}
