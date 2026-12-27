// Conversión entre la grilla de ejemplares de la submuestra (textos) y los ejemplares de la base (BR-SUB).
import { catalogos } from './catalogos'
import type { EjemplarEntrada, ItemContenidoEntrada } from './tipos'
import type { Invalido } from './formulario'
import { numero, textoEntero, textoEscalado } from './lance'

/** Columnas de la grilla. El peso, el largo estándar y los pesos de órganos son opcionales (se activan por submuestra). */
export const COLUMNAS = [
  'largo', 'largoStd', 'peso', 'gonada', 'higado', 'eviscerado', 'sexo', 'estadio', 'replecion', 'contenido', 'comentarios'
] as const
export type Columna = (typeof COLUMNAS)[number]
export const OPCIONALES = ['peso', 'largoStd', 'gonada', 'higado', 'eviscerado'] as const
export type Opcional = (typeof OPCIONALES)[number]

/** Porcentaje y piezas de un grupo del contenido, como se escriben. */
export interface DetalleContenido {
  id?: string
  codigo: string
  porcentaje: string
  piezas: string
}

/** Un renglón de la grilla, como se escribe. `contenido` son los códigos de los grupos («EUF MZA»). */
export type FilaEjemplar = Record<Columna, string> & { id?: string; detalle: DetalleContenido[] }

export const filaVacia = (): FilaEjemplar => ({
  largo: '', largoStd: '', peso: '', gonada: '', higado: '', eviscerado: '', sexo: '', estadio: '', replecion: '', contenido: '', comentarios: '',
  detalle: []
})

/** Largo en la unidad de la muestra; se guarda en mm. */
const textoLargo = (mm: number | null, unidad: string) => (mm == null ? '' : unidad === 'mm' ? textoEntero(mm) : textoEscalado(mm, 1))
const textoNumero = (n: number | null) => (n == null ? '' : textoEntero(n))

export function filasDe(ejemplares: EjemplarEntrada[], unidad: string): FilaEjemplar[] {
  return ejemplares.map((e) => ({
    id: e.id,
    largo: textoLargo(e.largoTotalMm, unidad),
    largoStd: textoLargo(e.largoEstandarMm, unidad),
    peso: textoEscalado(e.pesoTotalGX10, 1),
    gonada: textoEscalado(e.pesoGonadaGX10, 1),
    higado: textoEscalado(e.pesoHigadoGX10, 1),
    eviscerado: textoEscalado(e.pesoEvisceradoGX10, 1),
    sexo: textoNumero(e.sexo),
    estadio: textoNumero(e.estadio),
    replecion: textoNumero(e.replecionGastrica),
    contenido: e.contenido.map((c) => c.grupoCodigo).join(' '),
    comentarios: e.comentarios ?? '',
    detalle: e.contenido.map((c) => ({ id: c.id, codigo: c.grupoCodigo, porcentaje: textoEscalado(c.porcentajeX10, 1), piezas: textoNumero(c.piezas) }))
  }))
}

/** Los códigos escritos en la celda de contenido, con el código del catálogo (sin importar mayúsculas) o null si no existe. */
export function codigosDe(texto: string): { escrito: string; codigo: string | null }[] {
  return texto
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((escrito) => ({ escrito, codigo: catalogos.value.gruposContenido.find((g) => g.codigo.toLowerCase() === escrito.toLowerCase())?.codigo ?? null }))
}

const vacia = (f: FilaEjemplar) => COLUMNAS.every((c) => !f[c].trim())

/** Las filas escritas → ejemplares (numerados en orden), con lo que no se pudo leer. Las filas en blanco no cuentan. */
export function leerFilas(filas: FilaEjemplar[], unidad: string): { ejemplares: (EjemplarEntrada & { fila: number })[]; invalidos: Invalido[] } {
  const invalidos: Invalido[] = []
  const ejemplares: (EjemplarEntrada & { fila: number })[] = []
  filas.forEach((f, i) => {
    if (vacia(f)) return
    const n = ejemplares.length + 1
    const leer = (columna: Columna, decimales: number, que: string) => {
      const v = numero(f[columna], decimales)
      if (v === null) return null
      if (Number.isNaN(v) || v < 0) {
        invalidos.push({ campo: `${i}-${columna}`, mensaje: `Ejemplar ${n}: ${que} no es válido${decimales ? ` (hasta ${decimales} decimal)` : ''}` })
        return null
      }
      return v
    }
    const decimalesLargo = unidad === 'mm' ? 0 : 1
    const contenido: ItemContenidoEntrada[] = []
    for (const { escrito, codigo } of codigosDe(f.contenido)) {
      if (!codigo) {
        invalidos.push({ campo: `${i}-contenido`, mensaje: `Ejemplar ${n}: «${escrito}» no es un grupo del contenido gástrico` })
        continue
      }
      const d = f.detalle.find((x) => x.codigo === codigo)
      const porcentaje = numero(d?.porcentaje ?? '', 1)
      const piezas = numero(d?.piezas ?? '', 0)
      if ((porcentaje !== null && Number.isNaN(porcentaje)) || (piezas !== null && Number.isNaN(piezas)))
        invalidos.push({ campo: `${i}-contenido`, mensaje: `Ejemplar ${n}: el porcentaje o las piezas de ${codigo} no son válidos` })
      contenido.push({
        id: d?.id,
        grupoCodigo: codigo,
        porcentajeX10: porcentaje === null || Number.isNaN(porcentaje) ? null : porcentaje,
        piezas: piezas === null || Number.isNaN(piezas) ? null : piezas
      })
    }
    ejemplares.push({
      fila: i,
      id: f.id,
      largoTotalMm: leer('largo', decimalesLargo, 'el largo'),
      largoEstandarMm: leer('largoStd', decimalesLargo, 'el largo estándar'),
      pesoTotalGX10: leer('peso', 1, 'el peso'),
      pesoGonadaGX10: leer('gonada', 1, 'el peso de la gónada'),
      pesoHigadoGX10: leer('higado', 1, 'el peso del hígado'),
      pesoEvisceradoGX10: leer('eviscerado', 1, 'el peso eviscerado'),
      sexo: leer('sexo', 0, 'el sexo'),
      estadio: leer('estadio', 0, 'el estadío'),
      replecionGastrica: leer('replecion', 0, 'la repleción'),
      comentarios: f.comentarios.trim() || null,
      contenido
    })
  })
  return { ejemplares, invalidos }
}

/** Dónde se marca, en la grilla, cada campo de los hallazgos del dominio. */
export const COLUMNA_DE: Record<string, Columna> = {
  largoTotalMm: 'largo', largoEstandarMm: 'largoStd', pesoTotalGX10: 'peso', sexo: 'sexo', estadio: 'estadio',
  replecionGastrica: 'replecion', contenido: 'contenido'
}
