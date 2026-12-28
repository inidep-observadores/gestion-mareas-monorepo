// Textos de las reglas de negocio que SIGMA muestra junto a cada código, tomados del catálogo de OBS 2027.
//
//   node scripts/catalogo-reglas.mjs --desde <repo de OBS 2027>
//
// El catálogo está escrito para quien programa: acá se quitan las referencias internas y se reescriben las reglas que
// las mencionan. No se incluyen las áreas que no se muestran (entre ellas, los controles internos de la importación).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'app/frontend/src/modules/datos-marea/reglas/catalogo-reglas.ts');
const AREAS = {
  MAR: 'Marea y etapas', LAN: 'Lances', ARR: 'Arrastre', RED: 'Redes', FIC: 'Ficha del buque', INS: 'Instrumental del buque',
  POZ: 'Plano de pozo', CAJ: 'Cajones', CUB: 'Cubicador de pozos', PLG: 'Palangres de la marea', PAL: 'Palangre',
  CAP: 'Captura por especie', MUE: 'Muestras', SUB: 'Submuestras biológicas', PRO: 'Producción', CAL: 'Calamar',
};
/** Redacción propia donde la del catálogo nombra cosas del programa. `''` la deja fuera. */
const REDACCION = {
  'BR-LAN-012': 'La presión se registra en hPa (mbar) o en mmHg, a elección; 1 hPa equivale a 0,75 mmHg.',
  'BR-LAN-013': 'Rangos esperados del ambiente: aire de −30 a 45 °C, superficie de −2 a 35 °C, fondo de −2 a 30 °C, presión de 900 a 1100 hPa y viento de 0 a 100 nudos.',
  'BR-LAN-015': 'El arte es obligatorio y debe ser una de las artes de la marea. En arrastre sale de la red del lance; sin red, se toma la de la marea si tiene una sola.',
  'BR-LAN-016': 'El estado del tiempo se registra en la escala INIDEP (1 a 9) y el estado del mar en la escala Beaufort (0 a 12).',
  'BR-CAP-004': 'La captura de cada especie se calcula según el método elegido: peso total, porcentaje de la captura del lance o peso de muestra.',
  'BR-MUE-003': 'La especie muestreada debe tener captura en ese lance: no se muestrea lo que no se capturó.',
  'BR-MUE-010': 'La muestra con estadío lleva estadíos de 1 a 5 (o la escala propia de la especie), debe estar separada por sexo y no se usa en langostino. Sin estadío, no lleva estadíos.',
  'BR-MUE-012': 'En la muestra armada por ejemplares las tallas salen de la submuestra, por lo que no se usa en el descarte ni en langostino.',
  'BR-SUB-005': 'El largo total del ejemplar debe estar dentro de las tallas de la muestra: desde la mínima hasta el final de la clase de la máxima.',
  'BR-PRO-008': 'En langostino la categoría es obligatoria y depende del producto: ENTERO, L1 a L6; COLITA o COLA, CM, CR, C1 o C2. Los demás productos de langostino no llevan categoría.',
  'BR-SUB-010': 'La repleción gástrica debe ser 0 (vacío), 1 (menos de 1/4), 2 (hasta la mitad), 3 (lleno) o 9 (regurgitado). En el calamar la escala es 0 (vacío), 1 (medio lleno), 2 (lleno) o 3 (muy lleno y dilatado).',
  'BR-SUB-012': 'El peso del ejemplar no debe apartarse más de un 30 % del que da la relación largo-peso de la especie. Solo se controla si la especie tiene relación y se midió con su largo habitual.',
  'BR-SUB-014': 'En la muestra armada por ejemplares, cada uno debe tener el largo con que se arma la muestra (total o estándar).',
  'BR-PAL-003': 'El filado no empieza antes de que termine el filado del lance anterior: no se filan dos líneas a la vez, aunque puede haber varias en el agua.',
  'BR-PAL-007': 'Se registran hasta 10 especies por lance.',
  'BR-PRO-005': 'Balance diario por especie: lo producido, llevado a peso vivo con el factor de conversión, no debe superar lo disponible (captura menos descarte, más remanente) en más de un 5 %.',
  'BR-PRO-014': 'En palangre el balance es acumulado: captura, por fecha de virado, menos producción en peso vivo. Se avisa el último día si el total no cierra dentro del 5 %: elaborado de más es error; de menos, advertencia.',
  'BR-CAL-007': 'La hectocotilización debe ser acorde al estadío: desde el IV, 35 % o más; antes, no más de 45 %.',
  'BR-CAL-013': 'Se registra un lance por día.',
  'BR-CAL-017': 'Se esperan 5 blocks muestreados por producto y clasificación en la marea.',
  'BR-CAL-018': '',
};
/** La fuente se muestra solo si es un documento que el usuario conoce. */
const FUENTE = /^(Manual del Observador[^,]*|Planilla[^,]*|Guía del Cubicador)/;

const { values } = parseArgs({ options: { desde: { type: 'string' } } });
if (!values.desde) throw new Error('Indique el repositorio de OBS 2027: --desde <repo>');
const md = readFileSync(join(values.desde, 'docs/reglas-negocio.md'), 'utf8').replace(/\r\n/g, '\n');

const reglas = {};
for (const linea of md.split('\n')) {
  const celdas = linea.split('|').slice(1, -1).map((c) => c.trim());
  const m = /^BR-([A-Z]{3})-(\d{3})((?: \/ \d{3})*)$/.exec(celdas[0] ?? '');
  if (!m || !AREAS[m[1]]) continue;
  const niveles = (celdas[2] ?? '').split('/').map((n) => n.trim()).filter((n) => n === 'error' || n === 'advertencia');
  const fuente = FUENTE.exec(celdas[3] ?? '')?.[1];
  // Una fila puede describir varias reglas seguidas (`BR-DBF-011 / 012`)
  for (const numero of [m[2], ...m[3].split('/').map((n) => n.trim()).filter(Boolean)]) {
    const codigo = `BR-${m[1]}-${numero}`;
    let texto = REDACCION[codigo] ?? celdas[1].replace(/\*\*|`|\*(?=\w)|(?<=\w)\*/g, '').replace(/ ?\((?:V: |BR-GEN|como VieiraOBS)[^)]*\)/g, '');
    if (!texto) continue;
    if (!/[.!?]$/.test(texto)) texto += '.';
    reglas[codigo] = { area: AREAS[m[1]], texto, ...(niveles.length && { niveles }), ...(fuente && { fuente }) };
  }
}
// Controles propios de SIGMA: no están en el catálogo de OBS 2027
for (const [codigo, texto] of Object.entries({
  'CM-PAL-001': 'El filado de un lance no debería empezar antes de que termine el virado del anterior.',
  'CM-TRK-001': 'La posición de inicio o de fin del lance debe poder alcanzarse desde el recorrido satelital del buque: navegando a 11 nudos desde los puntos de hasta 2 horas antes o después, no deben faltar más de 10 millas.',
  'CM-TRK-002': 'Sin puntos del recorrido satelital a menos de 2 horas, la posición del lance no se puede controlar.',
})) reglas[codigo] = { area: 'Controles de SIGMA', texto, niveles: ['advertencia'] };
reglas['BR-MAR-000'] = { area: AREAS.MAR, texto: 'La marea importada debe tener sus datos generales.', niveles: ['error'] };
// Reglas generales: su área no se toma del catálogo (casi todas son de uso del programa), pero estas dos acompañan hallazgos
reglas['BR-GEN-003'] = {
  area: 'Consistencia de la marea',
  texto:
    'Controles de la marea completa que no tienen una regla propia: la marea debe tener fecha de fin, etapas, lances y muestras; cada etapa, capitán y al menos un lance; cada lance, captura; cada especie y producto de la marea, registros de producción (salvo en poteras); y el buque, su ficha y los textos del informe final. Solo la falta de etapas es un error; lo demás son advertencias.',
  niveles: ['error', 'advertencia'],
};
reglas['BR-GEN-010'] = {
  area: 'Carga de datos',
  texto: 'Un campo numérico admite un número o una cuenta (+ − × ÷ y paréntesis), con coma o punto decimal. Lo escrito tiene que poder resolverse en un número que entre en el campo.',
  niveles: ['error'],
};

mkdirSync(dirname(DESTINO), { recursive: true });
writeFileSync(
  DESTINO,
  `// GENERADO por scripts/catalogo-reglas.mjs: no editar.
export interface ReglaNegocio {
  area: string;
  texto: string;
  niveles?: ('error' | 'advertencia')[];
  fuente?: string;
}

export const REGLAS: Record<string, ReglaNegocio> = ${JSON.stringify(Object.fromEntries(Object.entries(reglas).sort()), null, 2)};
`,
);
console.log(`${Object.keys(reglas).length} reglas escritas en ${DESTINO}`);
