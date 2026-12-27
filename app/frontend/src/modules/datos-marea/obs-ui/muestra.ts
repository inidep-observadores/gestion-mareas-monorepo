// Conversión entre la grilla de tallas (textos) y las frecuencias de la base, y lo que comparten la lista y el
// formulario de muestras.
import {
  calcularCapturas, CODIGO_LANGOSTINO, estadioMaximo, leerEstadios, NOMBRE_MEDIDA, textoEstadios, validarMuestra, type ContextoMuestra,
  type Hallazgo, type Juveniles
} from '../domain'
import { catalogos } from './catalogos'
import type { Combinacion, FrecuenciaEntrada, FrecuenciaEstadioEntrada, LanceEnLista, MuestraEntrada } from './tipos'
import type { Invalido } from './formulario'
import { numero, textoEntero, textoEscalado } from './lance'

export const CONTEOS = [
  'machos', 'hembras', 'indeterminados', 'langostinoMachosMaduros', 'langostinoHembrasMaduras', 'langostinoHembrasImpregnadas'
] as const
export type Conteo = (typeof CONTEOS)[number]

/** Un renglón de la grilla, como se escribe. */
export type FilaTalla = { talla: string } & Record<Conteo, string>

export const filaVacia = (talla = ''): FilaTalla => ({
  talla, machos: '', hembras: '', indeterminados: '', langostinoMachosMaduros: '', langostinoHembrasMaduras: '', langostinoHembrasImpregnadas: ''
})

/** En la muestra con estadío, machos y hembras de cada talla se escriben como la sucesión de sus estadíos. */
const SEXOS = [['machos', 1], ['hembras', 2]] as const

export function filasDe(frecuencias: FrecuenciaEntrada[], estadios: FrecuenciaEstadioEntrada[] | null = null): FilaTalla[] {
  return frecuencias.map((f) => {
    const fila = {
      talla: textoEscalado(f.tallaX10, 1),
      ...(Object.fromEntries(CONTEOS.map((c) => [c, f[c] ? textoEntero(f[c]) : ''])) as Record<Conteo, string>)
    }
    if (estadios) for (const [c, sexo] of SEXOS) fila[c] = textoEstadios(estadios.filter((e) => e.tallaX10 === f.tallaX10 && e.sexo === sexo))
    return fila
  })
}

const vacia = (f: FilaTalla) => !f.talla.trim() && CONTEOS.every((c) => !f[c].trim())

/**
 * Las filas escritas → frecuencias, con lo que no se pudo leer. Las filas en blanco no cuentan. Con `estadioMaximo`
 * (muestra con estadío), machos y hembras son la sucesión de estadíos de sus ejemplares, un dígito por ejemplar.
 */
export function leerFilas(
  filas: FilaTalla[], estadioMaximo: number | null = null
): { frecuencias: FrecuenciaEntrada[]; estadios: FrecuenciaEstadioEntrada[]; invalidos: Invalido[] } {
  const invalidos: Invalido[] = []
  const frecuencias: FrecuenciaEntrada[] = []
  const estadios: FrecuenciaEstadioEntrada[] = []
  filas.forEach((f, i) => {
    if (vacia(f)) return
    const talla = numero(f.talla, 1)
    if (talla === null) return void invalidos.push({ campo: `${i}-talla`, mensaje: `Falta la talla de la fila ${i + 1}` })
    if (Number.isNaN(talla) || talla <= 0) {
      return void invalidos.push({ campo: `${i}-talla`, mensaje: `La talla de la fila ${i + 1} no es válida (hasta 1 decimal)` })
    }
    const conteos = {} as Record<Conteo, number>
    for (const c of CONTEOS) {
      const sexo = estadioMaximo ? SEXOS.find(([clave]) => clave === c)?.[1] : undefined
      if (sexo && estadioMaximo) {
        const r = leerEstadios(f[c], estadioMaximo)
        if (r.invalidos.length)
          invalidos.push({ campo: `${i}-${c}`, mensaje: `Talla ${f.talla}: escriba el estadío de cada ejemplar, del 1 al ${estadioMaximo}` })
        conteos[c] = r.ejemplares
        for (const [estadio, cantidad] of r.conteos) estadios.push({ tallaX10: talla, sexo, estadio, cantidad })
        continue
      }
      const n = numero(f[c], 0)
      if (n !== null && (Number.isNaN(n) || n < 0)) invalidos.push({ campo: `${i}-${c}`, mensaje: `Talla ${f.talla}: la cantidad debe ser un entero` })
      conteos[c] = n === null || Number.isNaN(n) ? 0 : n
    }
    frecuencias.push({ tallaX10: talla, ...conteos })
  })
  return { frecuencias, estadios: estadios.toSorted((a, b) => a.tallaX10 - b.tallaX10 || a.sexo - b.sexo || a.estadio - b.estadio), invalidos }
}

export const ORIGENES: { valor: 0 | 1 | 2; texto: string }[] = [
  { valor: 0, texto: 'Captura' },
  { valor: 1, texto: 'Descarte' },
  { valor: 2, texto: 'Producción' }
]
export const nombreOrigen = (origen: number) => ORIGENES.find((o) => o.valor === origen)?.texto ?? ''

export const codigoDe = (especieId: string | null) => catalogos.value.especies.find((e) => e.id === especieId)?.codigoInidep
export const esLangostino = (especieId: string | null) => codigoDe(especieId) === CODIGO_LANGOSTINO
/** El último estadío de la escala de la especie (muestra con estadío). */
export const estadioMaximoDe = (especieId: string | null) => estadioMaximo(codigoDe(especieId))
export const relacionesDe = (especieId: string | null) => catalogos.value.largoPeso.filter((r) => r.especieId === especieId)

/** El largo habitual de la especie, según sus relaciones largo-peso (sin ellas, el total). */
export function largoHabitual(especieId: string | null): string {
  const tipo = relacionesDe(especieId)[0]?.tipoMedida ?? (esLangostino(especieId) ? 'LC' : 'LT')
  return NOMBRE_MEDIDA[tipo] ?? tipo
}

/** «57 · 27,9 %» */
export const textoJuveniles = (j: Juveniles) => `${j.cantidad} · ${textoEscalado(Math.round(j.porcentaje * 10), 1) || '0'} %`

/** «20,5 – 41 cm» */
export function rangoTallas(minimaX10: number | null, maximaX10: number | null, unidad: string): string {
  if (minimaX10 === null || maximaX10 === null) return ''
  return minimaX10 === maximaX10 ? `${textoEscalado(minimaX10, 1)} ${unidad}` : `${textoEscalado(minimaX10, 1)} – ${textoEscalado(maximaX10, 1)} ${unidad}`
}

/**
 * BR-MUE-003/004 con la captura del lance: la especie tiene que estar en la captura; la muestra de captura se compara
 * con la captura de su especie y la de descarte con su descarte (las de producción, no).
 */
export function contextoDe(
  m: Pick<MuestraEntrada, 'especieId' | 'origen' | 'mareaProductoId'>, lance: Pick<LanceEnLista, 'capturas' | 'capturaTotalG'> | undefined,
  combinaciones?: Combinacion[]
): ContextoMuestra {
  const ctx: ContextoMuestra = { codigoEspecie: codigoDe(m.especieId) }
  // BR-MUE-016: el producto de una muestra de producción es uno de la marea (sin la lista cargada, no se revisa)
  if (m.origen === 2 && m.mareaProductoId != null && combinaciones) {
    const c = combinaciones.find((x) => x.id === m.mareaProductoId)
    ctx.producto = c ? { especieId: c.especieId, categorias: c.categorias } : null
  }
  if (!lance) return ctx
  const i = lance.capturas.findIndex((c) => c.especieId === m.especieId)
  if (m.origen === 2) return { ...ctx, especieConCaptura: i >= 0 }
  const calculo = calcularCapturas(lance.capturas, lance.capturaTotalG)
  const item = i < 0 ? undefined : calculo.items[i]
  return { ...ctx, especieConCaptura: i >= 0, capturaEspecieG: (m.origen === 0 ? item?.capturaG : item?.descarteG) ?? null }
}

export function revisarMuestra(
  m: MuestraEntrada | (Omit<MuestraEntrada, 'especieId'> & { especieId: string | null }), lance: LanceEnLista | undefined, combinaciones?: Combinacion[]
): Hallazgo[] {
  // Cargada por ejemplares, las tallas no se cargan: salen de la submuestra al guardar
  const propias = !m.cargaPorEjemplares
  return validarMuestra({ ...m, cantidadEjemplares: m.ejemplaresSubmuestra?.length }, propias ? m.frecuencias : [], contextoDe(m as MuestraEntrada, lance, combinaciones), propias ? m.estadios : [])
}
