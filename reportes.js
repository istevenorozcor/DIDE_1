"use strict";
/* Almacén de reportes: Google Sheets (compartido) si hay APPS_SCRIPT_URL; si no, este navegador. */
const Reportes = (() => {
  const remoto = !!CONFIG.APPS_SCRIPT_URL, K = "dide_reportes";
  let memoria = [];
  const guardado = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const locales = () => { try { return JSON.parse(localStorage.getItem(K)) || memoria; } catch (e) { return memoria; } };
  async function llamar(cuerpo) {
    const r = await fetch(CONFIG.APPS_SCRIPT_URL, {method: "POST", headers: {"Content-Type": "text/plain;charset=utf-8"},
      body: JSON.stringify({...cuerpo, clave: guardado("dide_clave")})});
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "Error");
    return j;
  }
  return {
    remoto, guardado, guardar,
    async listar() { return remoto ? (await llamar({accion: "listar"})).reportes : locales(); },
    async crear(datos) {
      if (remoto) return (await llamar({accion: "crear", reporte: datos})).reporte;
      const rep = {folio: "R-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 5).toUpperCase(), estampado: new Date().toISOString(), ...datos};
      memoria = [...locales(), rep];
      if (!guardar(K, JSON.stringify(memoria))) throw new Error("No fue posible guardar en el navegador");
      return rep;
    }
  };
})();
