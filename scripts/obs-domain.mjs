// Reglas y cálculos de OBS 2027 en SIGMA. Ver packages/obs-domain/README.md.
//
//   node scripts/obs-domain.mjs                          regenera las copias de backend y frontend
//   node scripts/obs-domain.mjs --verificar              falla si algo se editó a mano o quedó sin regenerar
//   node scripts/obs-domain.mjs --desde <repo> [--ref r] trae las reglas de un commit de OBS 2027 (por defecto, HEAD)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAQUETE = join(RAIZ, 'packages/obs-domain');
const ORIGEN = join(PAQUETE, 'origen.json');
const COPIAS = ['app/backend/src/obs-domain', 'app/frontend/src/modules/datos-marea/domain'];
const AVISO =
  '// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs\n';
/** Esquemas de las versiones del formato que SIGMA acepta; el que no lleva número es el de la última. */
const ESQUEMAS = ['marea.schema.v2.json', 'marea.schema.v3.json', 'marea.schema.v4.json', 'marea.schema.json'];
/** Carpeta o archivo de OBS 2027 → destino dentro del paquete. */
const FUENTES = [
  ['packages/domain/src/', 'src/'],
  ['packages/domain/test/', 'test/'],
  ...['ejemplo-marea.json', ...ESQUEMAS, 'modelo-sigma.prisma'].map((f) => [
    `docs/integracion-sigma/${f}`,
    `contrato/${f}`,
  ]),
  ['packages/db/seed/catalogos.json', 'contrato/catalogos.json'],
];
/** Archivos del contrato que la imagen del backend necesita dentro de su carpeta. */
const COPIAS_DEL_CONTRATO = [
  ['contrato/catalogos.json', 'app/backend/prisma/data/obs2027-catalogos.json'],
  ...ESQUEMAS.map((f) => [`contrato/${f}`, `app/backend/src/datos-marea/schemas/${f}`]),
];

const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const suma = (texto) => createHash('sha256').update(texto).digest('hex');
const listar = (carpeta) =>
  existsSync(carpeta)
    ? readdirSync(carpeta, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name).slice(carpeta.length + 1).replaceAll('\\', '/'))
        .sort()
    : [];

function escribir(ruta, texto) {
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, texto);
}

function traer(repo, ref) {
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const commit = git('rev-parse', `${ref}^{commit}`).trim();
  const version = JSON.parse(git('show', `${commit}:packages/domain/package.json`)).version;
  const archivos = {};
  for (const [fuente, destino] of FUENTES) {
    const rutas = git('ls-tree', '-r', '--name-only', commit, '--', fuente).split('\n').filter(Boolean);
    if (!rutas.length) throw new Error(`OBS 2027 no tiene ${fuente} en ${ref}`);
    for (const ruta of rutas) archivos[destino + ruta.slice(fuente.length)] = git('show', `${commit}:${ruta}`).replace(/\r\n/g, '\n');
  }
  // Recién con todo leído se reemplaza lo anterior
  for (const carpeta of ['src', 'test', 'contrato']) rmSync(join(PAQUETE, carpeta), { recursive: true, force: true });
  for (const [ruta, texto] of Object.entries(archivos)) escribir(join(PAQUETE, ruta), texto);
  const sumas = Object.fromEntries(Object.entries(archivos).sort(([a], [b]) => (a < b ? -1 : 1)).map(([r, t]) => [r, suma(t)]));
  escribir(ORIGEN, `${JSON.stringify({ version, commit, archivos: sumas }, null, 2)}\n`);
  console.log(`Reglas de OBS 2027 ${version} (${commit.slice(0, 7)})`);
}

function generar() {
  for (const copia of COPIAS) {
    const destino = join(RAIZ, copia);
    rmSync(destino, { recursive: true, force: true });
    for (const f of listar(join(PAQUETE, 'src'))) escribir(join(destino, f), AVISO + leer(join(PAQUETE, 'src', f)));
    console.log(`Copia generada: ${copia}`);
  }
  for (const [origen, destino] of COPIAS_DEL_CONTRATO) escribir(join(RAIZ, destino), leer(join(PAQUETE, origen)));
}

function verificar() {
  const problemas = [];
  const comparar = (carpeta, esperados, contenidoEsperado) => {
    const hay = listar(carpeta);
    for (const f of hay.filter((x) => !esperados.includes(x))) problemas.push(`sobra ${join(carpeta, f)}`);
    for (const f of esperados) {
      if (!hay.includes(f)) problemas.push(`falta ${join(carpeta, f)}`);
      else if (!contenidoEsperado(f, leer(join(carpeta, f)))) problemas.push(`cambió ${join(carpeta, f)}`);
    }
  };
  const { archivos } = JSON.parse(leer(ORIGEN));
  for (const carpeta of ['src', 'test', 'contrato']) {
    const propios = Object.keys(archivos).filter((r) => r.startsWith(`${carpeta}/`)).map((r) => r.slice(carpeta.length + 1));
    comparar(join(PAQUETE, carpeta), propios, (f, texto) => suma(texto) === archivos[`${carpeta}/${f}`]);
  }
  const reglas = listar(join(PAQUETE, 'src'));
  for (const copia of COPIAS) comparar(join(RAIZ, copia), reglas, (f, texto) => texto === AVISO + leer(join(PAQUETE, 'src', f)));
  for (const [origen, destino] of COPIAS_DEL_CONTRATO) {
    const ruta = join(RAIZ, destino);
    if (!existsSync(ruta)) problemas.push(`falta ${ruta}`);
    else if (leer(ruta) !== leer(join(PAQUETE, origen))) problemas.push(`cambió ${ruta}`);
  }
  if (problemas.length) {
    console.error(`Las reglas de OBS 2027 no coinciden con su origen:\n- ${problemas.join('\n- ')}`);
    process.exit(1);
  }
  console.log('Las reglas de OBS 2027 coinciden con su origen.');
}

const { values } = parseArgs({
  options: { desde: { type: 'string' }, ref: { type: 'string', default: 'HEAD' }, verificar: { type: 'boolean' } },
});
if (values.verificar) verificar();
else {
  if (values.desde) traer(resolve(values.desde), values.ref);
  generar();
}
