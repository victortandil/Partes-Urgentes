'use strict';
// Los once CPR de la Coordinación Zonal Olavarría. Cada app usa los que dice su perfil.
// carto: nombre en el mapa; g: nombre del partido; base: ciudad cabecera; sub: sub coordinación de la que depende
const CPR_T = {
  Azul: { carto: 'Azul', base: [-36.777, -59.8585], area: '2281', rx: 'AZUL', sub: 'Tandil' }, Tandil: { carto: 'Tandil', base: [-37.3217, -59.1332], area: '249', rx: 'TANDIL', sub: 'Tandil' },
  'Juárez': { carto: 'Benito Juárez', g: 'Benito Juárez', base: [-37.6773, -59.8045], area: '2292', rx: 'JUAREZ', sub: 'Tandil' }, Rauch: { carto: 'Rauch', base: [-36.7746, -59.0896], area: '2297', rx: 'RAUCH', sub: 'Tandil' },
  'Las Flores': { carto: 'Las Flores', base: [-36.0143, -59.0989], area: '2244', rx: 'FLORES', sub: 'Tandil' }, 'Olavarría': { carto: 'Olavarria', base: [-36.8927, -60.3225], area: '2284', rx: 'OLAVARRIA', sub: 'Olavarría' },
  'Bolívar': { carto: 'Bolivar', base: [-36.2297, -61.1134], area: '2314', rx: 'BOLIVAR', sub: 'Olavarría' }, Laprida: { carto: 'Laprida', base: [-37.5442, -60.7969], area: '2285', rx: 'LAPRIDA', sub: 'Olavarría' },
  Lamadrid: { carto: 'General La Madrid', g: 'General La Madrid', base: [-37.2478, -61.2622], area: '2286', rx: 'LA ?MADRID', sub: 'Olavarría' }, 'Tapalqué': { carto: 'Tapalque', base: [-36.3567, -60.0250], area: '2283', rx: 'TAPALQUE', sub: 'Olavarría' },
  Alvear: { carto: 'General Alvear', g: 'General Alvear', base: [-36.0222, -60.0142], area: '2344', rx: 'ALVEAR', sub: 'Olavarría' }
};
const CPRS_P = PERFIL.cprs, ES_COORD = PERFIL.id === 'coordinacion', ORDEN_CPR = ['Azul', 'Juárez', 'Rauch', 'Las Flores', 'Tandil', 'Olavarría', 'Bolívar', 'Laprida', 'Lamadrid', 'Tapalqué', 'Alvear'].filter(c => CPRS_P.includes(c)).map(c => [c, new RegExp(CPR_T[c].rx), new RegExp('\\b' + CPR_T[c].rx + '\\b')]);
// q va en mayúsculas y sin acentos. ent: la palabra entera, para no leer AZULES
const cprHalla = (q, ent) => (ORDEN_CPR.find(x => x[ent ? 2 : 1].test(q)) || [null])[0];
// la propia dependencia y las que están por encima de los CPR
const RX_PROPIA = ES_COORD ? /\bS?C?ZSR|COORD(?:INACION|\.|\b)|SUB ?-?JEF|SUPERINTEND/ : /\bSC?ZSR|SUB ?-?(?:COORD|JEF)/;
const CARTO_CPR = Object.fromEntries(Object.entries(CPR_T).map(([c, x]) => [x.carto, c])), LA_PROPIA = 'la ' + PERFIL.propia, PROPIA_M = PERFIL.propia.toLowerCase();
document.title = `${PERFIL.app} - ${PERFIL.corto}`;
if (window.CARTO) for (const p of CARTO.partidos) p[1] = CPRS_P.includes(CARTO_CPR[p[0]]) ? 1 : 0;
