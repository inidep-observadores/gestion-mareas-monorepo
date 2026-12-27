// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
import { sumarDias } from './lance'
import { CODIGO_LANGOSTINO } from './muestra'
import { advertencia, alternativas, error, fechaTexto, type Hallazgo, num } from './validacion'

type N = number | null | undefined

/** BR-PRO-002: para un producto ENTERO se propone factor de conversión 1. */
export const proponerFactorX100 = (codigoProducto: string): number | null => (/\bENTERO\b/.test(codigoProducto) ? 100 : null)

/** BR-PRO-001 y 003 sobre una combinación especie + producto de la marea. */
export function validarMareaProducto(mp: { factorConversionX100?: N; factorBuqueX100?: N }): Hallazgo[] {
  const h: Hallazgo[] = []
  for (const [campo, rotulo] of [['factorConversionX100', 'El factor de conversión'], ['factorBuqueX100', 'El factor del buque']] as const) {
    const f = mp[campo]
    if (f == null) continue
    if (f < 0) h.push(error('BR-PRO-001', `${rotulo} es ${num(f / 100)}; no puede ser negativo`, campo))
    else if (f > 1000) h.push(advertencia('BR-PRO-003', `${rotulo} es ${num(f / 100)} (mayor que 10)`, campo))
  }
  return h
}

/** BR-PRO-009: el langostino se produce en cajas de 2 kg (convención de la flota). */
export const PESO_CAJA_G = 2000
export const pesoDeCajasG = (cajas: number) => cajas * PESO_CAJA_G

/** BR-PRO-008: categorías comerciales del langostino por producto; el resto de los productos no las restringe (null). */
export const CATEGORIAS_ENTERO = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'] as const
export const CATEGORIAS_COLITA = ['CM', 'CR', 'C1', 'C2'] as const
export function categoriasDeProducto(esLangostino: boolean, codigoProducto: string): readonly string[] | null {
  if (!esLangostino) return null
  if (codigoProducto === 'ENTERO') return CATEGORIAS_ENTERO
  if (codigoProducto === 'COLITA' || codigoProducto === 'COLA') return CATEGORIAS_COLITA
  return []
}

/** BR-PRO-008 y 009 sobre un registro de langostino: categoría de la lista y cajas enteras mayores que 0. */
export function validarRegistroLangostino(
  r: { categoria?: string | null; cajas?: N }, codigoProducto: string,
  /** La lista de la combinación; los productos que no traen la suya fija usan la que configuró el observador. */
  permitidas: readonly string[] = categoriasDeProducto(true, codigoProducto) ?? []
): Hallazgo[] {
  const h: Hallazgo[] = []
  if (permitidas.length) {
    if (!r.categoria) h.push(error('BR-PRO-008', `Falta la categoría (${permitidas.join(', ')})`, 'categoria'))
    else if (!permitidas.includes(r.categoria)) h.push(error('BR-PRO-008', `La categoría cargada es «${r.categoria}»; debe ser ${alternativas(permitidas)}`, 'categoria'))
  } else if (r.categoria) h.push(error('BR-PRO-008', `${codigoProducto} no lleva categoría`, 'categoria'))
  if (!(r.cajas != null && Number.isInteger(r.cajas) && r.cajas > 0)) h.push(error('BR-PRO-009', r.cajas == null ? 'Faltan las cajas: deben ser un número entero mayor que 0' : `Las cajas cargadas son ${num(r.cajas)}; deben ser un número entero mayor que 0`, 'cajas'))
  return h
}

/**
 * BR-PRO-016: las categorías de una combinación. Las fijas (langostino entero y colita, tronco y cabezas de merluza
 * negra) no se configuran; en el resto valen las que cargó el observador y, sin ninguna, la categoría es texto libre
 * (`lista` null), salvo en el langostino, que no lleva.
 */
export function categoriasDeCombinacion(codigoEspecie: string | null | undefined, codigoProducto: string, propias: readonly string[]) {
  const esLangostino = codigoEspecie === CODIGO_LANGOSTINO
  if (esProduccionEnBolsas(codigoEspecie, codigoProducto)) {
    return { fijas: true, lista: codigoProducto === 'TRONCO' ? CATEGORIAS_TRONCO.map((c): string => c.categoria) : [] }
  }
  const deFabrica = categoriasDeProducto(esLangostino, codigoProducto)
  if (deFabrica?.length) return { fijas: true, lista: [...deFabrica] as string[] }
  return { fijas: false, lista: propias.length || esLangostino ? [...propias] : null }
}

/** BR-PRO-016: con categorías configuradas, el registro lleva una de ellas. */
export function validarCategoriaPropia(categoria: string | null | undefined, lista: readonly string[]): Hallazgo[] {
  if (!lista.length) return []
  if (!categoria) return [error('BR-PRO-016', `Falta la categoría (${lista.join(', ')})`, 'categoria')]
  return lista.includes(categoria) ? [] : [error('BR-PRO-016', `La categoría cargada es «${categoria}»; debe ser ${alternativas(lista)}`, 'categoria')]
}

/** Las categorías escritas, sin vacías ni repetidas (sin distinguir mayúsculas). */
export function limpiarCategorias(categorias: readonly string[]): string[] {
  const vistas = new Map<string, string>()
  for (const c of categorias.map((x) => x.trim()).filter(Boolean)) if (!vistas.has(c.toUpperCase())) vistas.set(c.toUpperCase(), c)
  return [...vistas.values()]
}

/** Merluza negra: su producción de palangre se cuenta en bolsas, piezas y kilos. */
export const CODIGO_MERLUZA_NEGRA = '7218280201'

/** BR-PRO-015: categorías del tronco (H&G) de merluza negra, por peso de la pieza. */
export const CATEGORIAS_TRONCO = [
  { categoria: '0', descripcion: 'Juvenil (aleta dorsal posterior de menos de 31 cm)', piezasPorBolsa: 6 },
  { categoria: '1', descripcion: 'Hasta 4 kg', piezasPorBolsa: 6 },
  { categoria: '2', descripcion: '4 a 6 kg', piezasPorBolsa: 4 },
  { categoria: '3', descripcion: '6 a 8 kg', piezasPorBolsa: 3 },
  { categoria: '4', descripcion: '8 a 10 kg', piezasPorBolsa: 2 },
  { categoria: '5', descripcion: '10 a 14 kg', piezasPorBolsa: 2 },
  { categoria: '6', descripcion: '14 a 20 kg', piezasPorBolsa: 1 },
  { categoria: '7', descripcion: '20 a 35 kg', piezasPorBolsa: 1 },
  { categoria: '8', descripcion: 'Más de 35 kg', piezasPorBolsa: 1 }
] as const

export const esProduccionEnBolsas = (codigoEspecie: string | null | undefined, codigoProducto: string): boolean =>
  codigoEspecie === CODIGO_MERLUZA_NEGRA && (codigoProducto === 'TRONCO' || codigoProducto === 'CABEZAS')

/** Las piezas que corresponden a esas bolsas; null en las cabezas, que van a granel. */
export function piezasDeBolsas(categoria: string | null | undefined, bolsas: number): number | null {
  const c = CATEGORIAS_TRONCO.find((x) => x.categoria === categoria)
  return c ? bolsas * c.piezasPorBolsa : null
}

/** BR-PRO-015: el tronco admite las categorías 0 a 8 (o ninguna); las cabezas no llevan categoría. */
export function validarRegistroBolsas(r: { categoria?: string | null; bolsas?: N; piezas?: N }, codigoProducto: string): Hallazgo[] {
  const h: Hallazgo[] = []
  if (r.categoria) {
    if (codigoProducto !== 'TRONCO') h.push(error('BR-PRO-015', `${codigoProducto} no lleva categoría`, 'categoria'))
    else if (!CATEGORIAS_TRONCO.some((c) => c.categoria === r.categoria)) h.push(error('BR-PRO-015', `La categoría del tronco cargada es «${r.categoria}»; debe ser de 0 a 8`, 'categoria'))
  }
  for (const [campo, rotulo] of [['bolsas', 'Las bolsas'], ['piezas', 'Las piezas']] as const) {
    const n = r[campo]
    if (n != null && !(Number.isInteger(n) && n >= 0)) h.push(error('BR-PRO-015', `${rotulo} cargadas son ${num(n)}; deben ser un número entero`, campo))
  }
  return h
}

export interface FilaResumenCategoria {
  producto: string
  categoria: string | null
  bolsas: number
  piezas: number
  pesoG: number
}

/** El resumen por categoría del informe: primero el tronco, por categoría, y después las cabezas. */
export function resumenPorCategoria(
  registros: { producto: string; categoria?: string | null; bolsas?: N; piezas?: N; pesoG?: N }[]
): FilaResumenCategoria[] {
  const filas = new Map<string, FilaResumenCategoria>()
  for (const r of registros) {
    const categoria = r.categoria || null
    const clave = `${r.producto}|${categoria ?? ''}`
    const f = filas.get(clave) ?? { producto: r.producto, categoria, bolsas: 0, piezas: 0, pesoG: 0 }
    f.bolsas += r.bolsas ?? 0
    f.piezas += r.piezas ?? 0
    f.pesoG += r.pesoG ?? 0
    filas.set(clave, f)
  }
  return [...filas.values()].sort((a, b) => b.producto.localeCompare(a.producto) || (a.categoria ?? '~').localeCompare(b.categoria ?? '~'))
}

/** BR-PRO-006: el día en que cuenta la captura de un lance: su fecha y, en palangre, la del virado. */
export const fechaDeCaptura = (l: { fecha: string; fechaFin?: string | null; palangre?: { fechaVirado?: string | null } | null }): string =>
  l.palangre ? (l.palangre.fechaVirado ?? l.fechaFin ?? l.fecha) : l.fecha

/**
 * BR-PRO-011: la producción de un lance no es anterior a su captura; puede ser del día siguiente (lo pescado a última
 * hora se elabora al otro día) pero no más tarde. En palangre se cuenta desde el inicio del virado y hasta el día
 * siguiente a su fin.
 */
export function validarProduccionDeLance(fecha: string, lance: Parameters<typeof fechaDeCaptura>[0]): Hallazgo[] {
  if (!fecha || !lance.fecha) return []
  const desde = fechaDeCaptura(lance)
  const hasta = lance.palangre && lance.fechaFin && lance.fechaFin > desde ? lance.fechaFin : desde
  const que = lance.palangre ? 'del virado' : 'del lance'
  if (fecha < desde) return [error('BR-PRO-011', `La producción (${fechaTexto(fecha)}) no puede ser anterior a la fecha ${que} (${fechaTexto(desde)})`, 'fecha')]
  if (fecha > sumarDias(hasta, 1)) return [error('BR-PRO-011', `La producción (${fechaTexto(fecha)}) puede ser del día ${que} (${fechaTexto(hasta)}) o del siguiente, no de más tarde`, 'fecha')]
  return []
}

export interface DatosRegistroProduccion {
  fecha: string
  mareaProductoId?: string | null
  categoria?: string | null
  pesoG?: N
  lanceId?: string | null
}

const PESO_ALTO_G = 100_000 * 1000

/** BR-PRO-001 y 003 sobre un registro. */
export function validarRegistroProduccion(r: DatosRegistroProduccion): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!r.fecha) h.push(error('BR-PRO-001', 'Falta la fecha', 'fecha'))
  if (r.mareaProductoId == null) h.push(error('BR-PRO-001', 'Falta la especie y el producto', 'mareaProductoId'))
  if (!(r.pesoG != null && r.pesoG > 0)) h.push(error('BR-PRO-001', r.pesoG == null ? 'Falta el peso: debe ser mayor que 0' : `El peso cargado es ${num(r.pesoG / 1000)} kg; debe ser mayor que 0`, 'pesoG'))
  else if (r.pesoG > PESO_ALTO_G) h.push(advertencia('BR-PRO-003', `El registro tiene ${num(r.pesoG / 1000)} kg (más de 100 000)`, 'pesoG'))
  return h
}

/**
 * BR-PRO-004: registros con igual fecha, lance, especie y producto y categoría. Devuelve los índices repetidos.
 * `mareaProductoId` identifica acá a la especie y producto: con dos factores, quien llama pasa lo mismo en ambos.
 */
export function produccionDuplicada(registros: DatosRegistroProduccion[]): number[] {
  const clave = (r: DatosRegistroProduccion) => `${r.fecha}|${r.lanceId ?? ''}|${r.mareaProductoId}|${(r.categoria ?? '').trim().toUpperCase()}`
  const cuenta = new Map<string, number>()
  for (const r of registros) cuenta.set(clave(r), (cuenta.get(clave(r)) ?? 0) + 1)
  return registros.flatMap((r, i) => ((cuenta.get(clave(r)) ?? 0) > 1 ? [i] : []))
}

export interface CapturaDelDia {
  /** Fecha del lance; en palangre, la del virado (BR-PRO-006, `fechaDeCaptura`) */
  fecha: string
  especieId: string
  capturaG: number
  descarteG: number
}

export interface ProduccionDelDia {
  fecha: string
  especieId: string
  pesoG: number
  factorConversionX100: number
}

export interface RemanenteDeclarado {
  fecha: string
  especieId: string
  /** Lo que el observador estima que queda sin procesar al cerrar el día, en peso vivo. */
  remanenteG: number
}

export interface BalanceDiario {
  fecha: string
  especieId: string
  /** Captura − descarte de los lances del día */
  netaG: number
  /** Remanente del día anterior, que se procesa primero */
  deAyerG: number
  /** Σ producido × factor */
  reconstruidaG: number
  /** Lo que queda sin procesar según las cuentas: captura del día + remanente de ayer − producción */
  calculadoG: number
  /** Lo declarado por el observador, si lo hay */
  declaradoG: number | null
  /** El que vale: solo el que el observador confirmó (sin declaración, 0). Pasa al día siguiente */
  remanenteG: number
  /** Captura disponible: la del día más el remanente de ayer */
  disponibleG: number
  /** Lo que no se elaboró ni se declaró remanente: diferencia de estimación (o de declaración de producción); no se arrastra */
  diferenciaG: number
  hallazgos: Hallazgo[]
  /** El más grave: errores antes que advertencias */
  hallazgo: Hallazgo | null
}

const kgTexto = (g: number) => (Math.round(g / 10) / 100).toFixed(2).replace('.', ',')

/**
 * BR-PRO-005, 012 y 013: balance de masa diario con remanente. Lo que un día queda sin procesar pasa al siguiente y se
 * elabora primero. Se compara lo elaborado con lo disponible (captura del día + remanente de ayer). Solo es remanente
 * lo que el observador declara; lo que falta elaborar sin declarar es una diferencia de estimación (o de declaración
 * de la producción) y no pasa al día siguiente. El pescado no se guarda más de un día: si el remanente de ayer no se
 * terminó de procesar hoy es advertencia, y si sigue sin procesarse al día siguiente es error. Tolerancia en % ×100
 * (500 = 5 %) de lo disponible.
 */
export function balanceDiario(
  capturas: CapturaDelDia[], produccion: ProduccionDelDia[], remanentes: RemanenteDeclarado[] = [], toleranciaX100 = 500
): BalanceDiario[] {
  const filas: BalanceDiario[] = []
  const especies = new Set([...capturas, ...produccion, ...remanentes].map((x) => x.especieId))
  for (const especieId of especies) {
    const netas = new Map<string, number>()
    const elaboradas = new Map<string, number>()
    const declarados = new Map<string, number>()
    for (const c of capturas) if (c.especieId === especieId) netas.set(c.fecha, (netas.get(c.fecha) ?? 0) + c.capturaG - c.descarteG)
    for (const p of produccion)
      if (p.especieId === especieId) elaboradas.set(p.fecha, (elaboradas.get(p.fecha) ?? 0) + Math.round((p.pesoG * p.factorConversionX100) / 100))
    for (const r of remanentes) if (r.especieId === especieId) declarados.set(r.fecha, r.remanenteG)
    const dias = [...netas.keys(), ...elaboradas.keys(), ...declarados.keys()].sort()
    if (!dias.length) continue
    const ultimo = sumarDias(dias.at(-1)!, 2)

    let capas: { origen: string; g: number }[] = []
    for (let fecha = dias[0]!; fecha <= ultimo; fecha = sumarDias(fecha, 1)) {
      const deAyerG = capas.reduce((a, c) => a + c.g, 0)
      const netaG = Math.max(0, netas.get(fecha) ?? 0)
      if (netaG > 0) capas.push({ origen: fecha, g: netaG })
      const disponibleG = deAyerG + netaG
      const reconstruidaG = elaboradas.get(fecha) ?? 0
      const declaradoG = declarados.get(fecha) ?? null
      if (!disponibleG && !reconstruidaG && declaradoG === null) continue

      const tolerancia = Math.round((disponibleG * toleranciaX100) / 10_000)
      const calculadoG = disponibleG - reconstruidaG
      const hallazgos: Hallazgo[] = []
      if (calculadoG < -tolerancia) hallazgos.push(error('BR-PRO-005', `${fecha}: se elaboró más de lo disponible (captura del día y remanente de ayer): ${kgTexto(reconstruidaG)} kg en peso vivo contra ${kgTexto(disponibleG)} kg, ${kgTexto(-calculadoG)} kg de más`))
      let remanenteG = 0
      if (declaradoG !== null) {
        if (declaradoG > disponibleG + tolerancia) hallazgos.push(error('BR-PRO-012', `${fecha}: el remanente declarado (${kgTexto(declaradoG)} kg) es mayor que lo disponible (${kgTexto(disponibleG)} kg)`))
        else if (declaradoG - Math.max(0, calculadoG) > tolerancia) hallazgos.push(advertencia('BR-PRO-012', `${fecha}: el remanente declarado (${kgTexto(declaradoG)} kg) es mayor que lo que las cuentas dejan sin elaborar (${kgTexto(Math.max(0, calculadoG))} kg)`))
        remanenteG = Math.max(0, Math.min(declaradoG, disponibleG))
      }
      const diferenciaG = Math.max(0, calculadoG) - Math.min(remanenteG, Math.max(0, calculadoG))

      // Lo que sobra es lo último que entró: lo más viejo se procesa primero
      let procesar = disponibleG - remanenteG
      capas = capas.flatMap((c) => {
        const sacar = Math.min(c.g, procesar)
        procesar -= sacar
        return c.g - sacar > 0 ? [{ origen: c.origen, g: c.g - sacar }] : []
      })
      for (const c of capas) {
        if (c.origen === fecha || c.g <= tolerancia) continue
        if (c.origen === sumarDias(fecha, -1)) hallazgos.push(advertencia('BR-PRO-013', `${fecha}: queda sin procesar pescado de ayer`))
        else hallazgos.push(error('BR-PRO-013', `${fecha}: queda sin procesar pescado de hace más de un día`))
      }
      const hallazgo = hallazgos.find((h) => h.nivel === 'error') ?? hallazgos[0] ?? null
      filas.push({ fecha, especieId, netaG, deAyerG, reconstruidaG, calculadoG: Math.max(0, calculadoG), declaradoG, remanenteG, disponibleG, diferenciaG, hallazgos, hallazgo })
    }
  }
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.especieId.localeCompare(b.especieId))
}

/**
 * BR-PRO-014: en palangre una línea se vira durante muchas horas y su pescado se procesa entre dos fechas, así que el
 * balance no cierra día por día. Se lleva el saldo acumulado (capturado − elaborado) y solo se avisa en el último día,
 * si el total de la marea no cierra dentro de la tolerancia. En cada fila `deAyerG` es el saldo anterior y
 * `diferenciaG` el saldo del día, negativo si se lleva elaborado más de lo capturado.
 */
export function balanceAcumulado(capturas: CapturaDelDia[], produccion: ProduccionDelDia[], toleranciaX100 = 500): BalanceDiario[] {
  const filas: BalanceDiario[] = []
  for (const especieId of new Set([...capturas, ...produccion].map((x) => x.especieId))) {
    const netas = new Map<string, number>()
    const elaboradas = new Map<string, number>()
    for (const c of capturas) if (c.especieId === especieId) netas.set(c.fecha, (netas.get(c.fecha) ?? 0) + c.capturaG - c.descarteG)
    for (const p of produccion)
      if (p.especieId === especieId) elaboradas.set(p.fecha, (elaboradas.get(p.fecha) ?? 0) + Math.round((p.pesoG * p.factorConversionX100) / 100))
    const dias = [...new Set([...netas.keys(), ...elaboradas.keys()])].filter((d) => (netas.get(d) ?? 0) > 0 || elaboradas.get(d)).sort()

    let saldo = 0
    let capturado = 0
    for (const [i, fecha] of dias.entries()) {
      const netaG = Math.max(0, netas.get(fecha) ?? 0)
      const reconstruidaG = elaboradas.get(fecha) ?? 0
      const deAyerG = saldo
      saldo += netaG - reconstruidaG
      capturado += netaG
      const hallazgos: Hallazgo[] = []
      if (i === dias.length - 1) {
        const tolerancia = Math.round((capturado * toleranciaX100) / 10_000)
        const totales = `${kgTexto(capturado - saldo)} kg en peso vivo contra ${kgTexto(capturado)} kg capturados`
        if (saldo < -tolerancia) hallazgos.push(error('BR-PRO-014', `Al ${fecha} se elaboró más de lo capturado en la marea: ${totales}`))
        else if (saldo > tolerancia) hallazgos.push(advertencia('BR-PRO-014', `Al ${fecha} falta elaborar parte de lo capturado en la marea: ${totales}`))
      }
      filas.push({
        fecha, especieId, netaG, deAyerG, reconstruidaG, calculadoG: Math.max(0, saldo), declaradoG: null, remanenteG: 0,
        disponibleG: deAyerG + netaG, diferenciaG: saldo, hallazgos, hallazgo: hallazgos[0] ?? null
      })
    }
  }
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.especieId.localeCompare(b.especieId))
}
