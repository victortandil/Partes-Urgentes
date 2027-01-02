'use strict';
// Leer un Word o un Excel lleva varios segundos en un celular. Se hace en un hilo aparte, con los mismos lectores, para que la pantalla siga respondiendo.
// Si el celular no deja abrir ese hilo, o se corta, el trabajo se hace como siempre en el principal: nunca se pierde un archivo.
const Aparte = (() => {
  // estas funciones se copian al hilo: solo pueden usar Lector y Excel
  const TRABAJOS = {
    excel: async (b, completa) => { if (!await Excel.es(b)) return null; const h = await (completa ? Excel.leerCompleta(b) : Excel.leer(b)); return { h, varios: Lector.varios(h), cpr: Lector.detectarCpr(...h.flatMap(y => y.f.slice(0, 40).map(f => f.join(' ')))) }; },
    texto: b => Lector.texto(b), tablas: b => Lector.tablas(b), filas: b => Lector.filas(b), parte: (...a) => Lector.parte(...a), planilla: (...a) => Lector.planilla(...a)
  };
  const ARCHIVOS = ['/static/perfil.js', '/static/dependencias.js', '/reglas.js', '/lector.js', '/excel.js'], ESPERA = 90000; let hilo = null, n = 0, no = false; const espera = new Map();
  const atiende = () => { let c = Promise.resolve(); self.onmessage = e => { const { i, f, a } = e.data; c = c.then(async () => { try { self.postMessage({ i, r: await TRABAJOS[f](...a) }); } catch (x) { self.postMessage({ i, e: String(x && x.message || x), nl: x instanceof Lector.NoLegible }); } }); }; };
  function corta() { const h = hilo; hilo = null; if (h) h.then(x => x.terminate(), () => { }); for (const ok of espera.values()) ok(null); espera.clear(); } // lo que estaba pendiente se hace en el principal
  function abrir() {
    return hilo = hilo || (async () => {
      const t = await Promise.all(ARCHIVOS.map(async u => { const r = await fetch(u); if (!r.ok) throw new Error('falta ' + u); return r.text(); })), u = URL.createObjectURL(new Blob(['self.window = self; self.document = {};\n', ...t.map(x => x + '\n'), `const TRABAJOS = { ${Object.entries(TRABAJOS).map(([k, f]) => `${k}: ${f}`).join(', ')} };\n(${atiende})();`], { type: 'text/javascript' }));
      const w = new Worker(u); w.onmessage = ({ data: d }) => { const ok = espera.get(d.i); espera.delete(d.i); if (ok) ok(d); }; w.onerror = e => { e.preventDefault(); falla(e.message); }; return w;
    })();
  }
  const falla = t => { if (!no) Registro.anotar('lectura', 'hilo aparte', t || 'no abrió'); no = true; corta(); setTimeout(() => { no = false; }, 60000); }; // si fue un tropiezo, al minuto se vuelve a probar
  async function hacer(f, a) {
    let d = null, r; if (!no && window.Worker) try { const w = await abrir(), i = ++n; d = await new Promise(ok => { espera.set(i, ok); r = setTimeout(corta, ESPERA); w.postMessage({ i, f, a }); }); } catch (e) { falla(e.message); } finally { clearTimeout(r); }
    if (!d) return TRABAJOS[f](...a); if (d.e !== undefined) throw d.nl ? new Lector.NoLegible(d.e) : new Error(d.e); return d.r;
  }
  const pide = f => (...a) => hacer(f, a);
  return { ...Object.fromEntries(Object.keys(TRABAJOS).map(k => [k, pide(k)])), anda: () => !!hilo && !no, apagar: () => { no = true; corta(); }, prender: () => { no = false; } };
})();
