'use strict';
// Robos calificados, aparte de los demás robos y con sus variantes: armas, lesiones, privación de la libertad, banda, despoblado. Un mismo robo puede tener más de una.
// El tipo lo pone el lector de partes. Acá se busca cada variante: primero en la carátula, el extracto y la modalidad, y si no en el relato, y se dice de dónde salió
const Robos = (() => {
  const USO = '(?:\\bA PUNTA DE|\\bESGRIM\\w+|\\bAPUNT(?:A|AN|O|ARON|ANDO)\\w*|\\bEXHIB(?:E|EN|IO|IERON|IENDO)|\\bPORTA(?:N|BA|BAN|NDO)|\\bARMAD[OA]S? CON|\\b(?:AMENAZ|INTIMID|ABORD|REDUC|REDUJ)\\w+[^.;\\n]{0,50}\\bCON)\\s+[^.;\\n]{0,40}?', DE = '(?<!ROBO DE )(?<!ROBO DE UNA )(?<!SUSTRACCION DE )';
  const FUE = '(?:ARMAS? (?:LARGAS? |CORTAS? )?(?:TIPO |DE FUEGO)|PISTOLA|REVOLVER|ESCOPETA|CARABINA|FUSIL|RIFLE)', BLA = '(?:ARMAS? BLANCAS?|CUCHILL\\w*|FACON|MACHETE|PUNAL|NAVAJA)', OTR = '(?:ARMA\\b|PALOS?\\b|BARRETA|HIERROS?\\b|MARTILLO|HACHA|PIEDRAS?\\b|DESTORNILLADOR)', LIB = 'PRIV\\w*\\.? (?:ILEG\\w*\\.? )?(?:(?:DE|LA|A|SU) ){0,3}LIBERTAD';
  // clave, nombre, artículo del Código Penal, en la carátula, en el relato
  const V = [
    ['fuego', 'Con arma de fuego', 'art. 166 inc. 2', DE + FUE, USO + FUE + '|\\bEFECTU\\w+ [^.;\\n]{0,20}DISPAROS?'],
    ['blanca', 'Con arma blanca', 'art. 166 inc. 2', DE + BLA, USO + BLA],
    ['arma', 'Con otra arma o sin precisar cuál', 'art. 166 inc. 2', '(?:CON|USO DE|MEDIANTE|USANDO|PORTANDO) (?:EL |UN |UNA |USO DE ){0,3}ARMAS?\\b|MANO ARMADA', USO + OTR],
    ['lesion', 'Con lesiones', 'art. 166 inc. 1 si son graves o gravísimas', '\\bLESION(?:ES|AD)?', REGLA_L()],
    ['libertad', 'Con privación de la libertad', 'concurre con los arts. 141 y 142', LIB, LIB + '|\\bMANIAT\\w+|\\bREHEN(?:ES)?\\b|\\b(?:ATA(?:N|DO|DA|DOS|DAS|RON)|ENCERR\\w+)\\b[^.;\\n]{0,40}(?:DE (?:PIES|MANOS)|EN (?:EL|LA|UN|UNA) (?:BANO|PIEZA|HABITACION|GALPON|DEPOSITO|BAUL))'],
    ['muerte', 'Con homicidio', 'art. 165', 'HOMICIDIO|\\bMUERTE\\b|\\b165\\b', null],
    ['banda', 'En banda o entre tres o más', 'arts. 166 inc. 2 y 167 inc. 2', '\\bBANDA\\b', '\\b(?:TRES|CUATRO|CINCO|SEIS|0?[3-9])\\)? (?:\\(\\w+\\) )?(?:SUJETOS|MASCULINOS|INDIVIDUOS|DELINCUENTES|ENCAPUCHADOS|MALVIVIENTES|AUTORES)'],
    ['despo', 'En despoblado', 'art. 167 inc. 1', 'DESPOBLADO', null],
    ['fract', 'Con fractura o escalamiento', 'art. 167 incs. 3 y 4', 'ESCALAMIENTO|EFRACCION|FRACTURA (?:DE )?(?:PUERTA|PARED|VENTANA|TECHO|CERCO)|\\bESCRUCHE', '\\b(?:ROMP|ROTUR|FORZ|FORCE|VIOLENT|BARRETE)\\w*[^.;\\n]{0,50}(?:PUERTA|VENTANA|CERRADURA|CANDADO|REJAS?\\b|PARED|TECHO)'],
    ['mora', 'Con gente en la vivienda', '', 'ENTRADERA|MORADORES', '\\bMORADORES\\b|MIENTRAS (?:SE ENCONTRABAN? )?(?:DORMI|DESCANS|DURMIENDO)\\w*|\\bENTRADERA\\b'],
    ['vehi', 'De un vehículo', '', 'ROBO (?:DE |DEL |UN )?(?:AUTOMOTOR|VEHICULO|CAMIONETA|AUTO\\b|MOTO\\w*|CAMION)', null]
  ].map(([k, n, a, c, r]) => ({ k, n, a, c: new RegExp(c), r: r && new RegExp(r) }));
  function REGLA_L() { return '(?:PROPIN|PROVOC|CAUS|OCASION)\\w* [^.;\\n]{0,40}?(?:LESION|HERIDAS?\\b|GOLPES?\\b|TRAUMAT)|(?<!NO )(?<!SIN )\\bGOLPE(?:A|AN|ARON|ANDO|ADO|ADA|ADOS)\\w* (?:(?:BRUTAL|SALVAJE|FISICA)MENTE )?(?:A|AL|EN (?:LA CABEZA|EL ROSTRO|LA CARA))\\b'; }
  const CAL = /\bROBO\b(?:(?!\bHURTO|\bDANO|AMENAZA|ENCUBRIM)[^\n]){0,90}?(?:\bCALIFICADO|\bAGRAVADO|MANO ARMADA|CON ARMAS?\b|USO DE ARMA|EN BANDA\b|\b16[567]\b(?! ?(?:TER|QUATER|QUINQUIES)))|\bHOMICIDIO\b[^\n]{0,40}\bROBO\b/, AJENO = /(?:CAPTURA|COMPARENDO|PEDIDO|HALLAZGO|REQUISITORIA)[^\n]{0,90}\bROBO/, DICE = /CALIFICADO|\bCAL(?:IF)?\.|AGRAVADO|\b16[567]\b/;
  // null si no es un robo calificado. Un abigeato o un homicidio cuya carátula también dice robo calificado conserva su tipo y cuenta acá
  function de(h) {
    if (h._rc !== undefined && h._rt === h.tipo) return h._rc; h._rt = h.tipo; const limpio = s => mayus(s || '').replace(/[^\S\n]+/g, ' '), cab = limpio([h.calificacion, h.extracto, h.modalidad].filter(Boolean).join('\n'));
    if (h.tipo !== 'Robo calificado' && !(esDelito(h) && h.tipo !== 'Robo' && CAL.test(cab) && !AJENO.test(cab))) return h._rc = null;
    const rel = limpio(h.sintesis), v = []; for (const x of V) { const c = x.c.test(cab); if (!c && !(x.r && x.r.test(rel))) continue; if (x.k === 'arma' && v.some(y => y.k === 'fuego' || y.k === 'blanca')) continue; v.push({ k: x.k, n: x.n, a: x.a, rel: !c }); }
    return h._rc = { v, dice: DICE.test(cab), otro: h.tipo !== 'Robo calificado' };
  }
  const lista = hs => unaVez(hs.filter(h => de(h))), variantes = l => [...V.map(x => [x.k, x.n, l.filter(h => de(h).v.some(y => y.k === x.k))]), ['sin', 'Sin más detalle en el parte', l.filter(h => !de(h).v.length)]].filter(x => x[2].length);
  return { de, lista, variantes, V };
})();
const robosT = n => `${n} ${n === 1 ? 'robo calificado' : 'robos calificados'}`, corteR = t => t.replace(/^(Con|En|De) /, (m, a) => a.toLowerCase() + ' ');
const fraseR = (l, max = 4) => Robos.variantes(l).filter(x => x[0] !== 'sin').sort((a, b) => b[2].length - a[2].length).slice(0, max).map(([, n, x]) => `${x.length} ${corteR(n)}`).join(', ');
function verRobos(l, sub) { // todos, separados por variante
  const vs = Robos.variantes(l), rel = l.filter(h => !Robos.de(h).dice); return ventana('Robos calificados', [sub, robosT(l.length)].filter(Boolean).join('. '), [
    S.u.rol !== 'cpr' && l.length ? el('p', {}, el('b', {}, 'Por CPR: '), contar(l, h => h.cpr || 'Sin identificar').map(([c, n]) => `${c} ${n}`).join(', ') + '.') : null,
    vs.map(([, n, x]) => secV(`${n}`, x.map(h => parteV(h)), 8)), notaR(l, rel)], [botonPdf()]);
}
const notaR = (l, rel = l.filter(h => !Robos.de(h).dice)) => el('p.sub', { style: 'margin:10px 0 0' }, 'Un mismo robo puede estar en más de una variante, así que no suman el total.' + (rel.length ? ` En ${rel.length} la carátula no dice "calificado" ni "agravado": ${rel.length === 1 ? 'se tomó' : 'se tomaron'} por lo que cuenta el parte. La calificación la define la fiscalía.` : ''));
function cajaRobos(hs, per, vacio) { // para Estadísticas
  const l = Robos.lista(hs); if (!l.length) return vacio ? el('section.caja.seccion.robc', {}, el('h2', {}, 'Robos calificados'), el('p.sub', { style: 'margin:0' }, 'Ninguno en este período.')) : null; const vs = Robos.variantes(l), mx = Math.max(...vs.map(x => x[2].length)), cp = S.u.rol === 'cpr' ? [] : S.est.cprs.filter(c => l.some(h => h.cpr === c));
  return [el('section.caja.seccion.robc', {}, el('h2', {}, 'Robos calificados'), el('button.rtot', { type: 'button', onclick: () => verRobos(l, per) }, el('strong', {}, String(l.length)), el('span.sub', {}, `de ${hs.filter(esDelito).length} hechos. Van aparte de los demás robos. Ver todos`)),
    vs.map(([, n, x]) => el('button.barra', { type: 'button', title: `${n}: ${x.length}`, onclick: () => verNumero(`Robos calificados: ${corteR(n)}`, x, per) }, el('span', {}, n), el('span.p', {}, el('i', { style: `width:${x.length / mx * 80}%` }), String(x.length)))), notaR(l)),
    cp.length > 1 ? calorG('Robos calificados: cada CPR', ['Total', ...vs.map(x => x[1].replace(/^(Con|En|De) (?:otra )?/, '').replace(/ o (?:sin precisar cuál|entre tres o más|escalamiento)$/, '').replace(/^./, c => c.toUpperCase()))], cp.map(c => { const t = l.filter(h => h.cpr === c); return [c, [{ n: t.length, v: () => verRobos(t, `CPR ${c}. ${per}`) }, ...vs.map(([, n, x]) => { const y = x.filter(h => h.cpr === c); return { n: y.length, t: `${n}, CPR ${c}`, v: () => verNumero(`${n}, CPR ${c}`, y, per) }; })]]; })) : null];
}
// un renglón destacado para el inicio y para la lista de hechos
function franjaRobos(hs, de, per) { const l = Robos.lista(hs); if (!l.length) return null; const f = fraseR(l); return el('button.caja.franjar', { type: 'button', onclick: () => verRobos(l, per) }, icoH({ tipo: 'Robo calificado' }), el('span', {}, el('b', {}, `${robosT(l.length)}${de ? ' ' + de : ''}`), f ? el('span.sub', {}, f + '.') : null)); }
const etiqR = h => { const r = Robos.de(h); return r ? el('span.etr', {}, (r.otro ? [{ n: 'También robo calificado' }] : []).concat(r.v.slice(0, 4)).map(x => el('span.et.rev', {}, x.n))) : null; };
function bloqueRobo(h) {
  const r = Robos.de(h); if (!r) return null;
  return [el('h3', {}, 'Robo calificado'), r.v.length ? el('ul.robv', {}, r.v.map(x => el('li', {}, el('b', {}, x.n), [x.a && `Código Penal, ${x.a}`, x.rel].filter(Boolean).length ? el('span.sub', {}, [x.a && `Código Penal, ${x.a}`, x.rel && 'Según el relato'].filter(Boolean).join('. ') + '.') : null))) : el('p', {}, 'El parte no dice por qué es calificado.'), r.dice ? null : el('p.sub', {}, 'La carátula no dice "calificado" ni "agravado". Se separó por lo que cuenta el parte: la calificación la define la fiscalía.')];
}
