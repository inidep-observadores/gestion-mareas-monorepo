// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Plano de pozo (BR-POZ) y cajones medidos (BR-CAJ) de la marea, como los pide la planilla de merluza:
// hasta 4 pozos con su geometría, cubicaje y toneladas, y hasta 3 cajones con cubicaje y peso.
import { advertencia, error, escalado, type Hallazgo, num } from './validacion'

type N = number | null | undefined

export const MAX_POZOS = 4
export const MAX_CAJONES = 3

export interface DatosPozo {
  geometria: string
  cubicajeM3X100?: N
  toneladasX10?: N
  cajonesTotales?: N
}

/** BR-POZ-001 a 004. `cantidadOtros` es la cantidad de pozos que ya tiene la marea (sin este). */
export function validarPozo(p: DatosPozo, cantidadOtros = 0): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!p.geometria?.trim()) h.push(error('BR-POZ-001', 'Indique el nombre de la sección (geometría)', 'geometria'))
  for (const [campo, rotulo] of [['cubicajeM3X100', 'El cubicaje'], ['toneladasX10', 'Las toneladas'], ['cajonesTotales', 'Los cajones']] as const) {
    const v = p[campo]
    if (v != null && !(v > 0)) h.push(error('BR-POZ-002', `${rotulo}: el valor cargado es ${escalado(campo, v)}; debe ser mayor que 0`, campo))
  }
  // Una tonelada de pescado ocupa más de 1 m³ con hielo: más toneladas que m³ no es creíble
  if (p.cubicajeM3X100 != null && p.toneladasX10 != null && p.cubicajeM3X100 > 0 && p.toneladasX10 / 10 > (p.cubicajeM3X100 / 100) * 1.2)
    h.push(advertencia('BR-POZ-003', `Las toneladas (${num(p.toneladasX10 / 10)} t) superan lo que admite un pozo de ${num(p.cubicajeM3X100 / 100)} m³: revise los datos`, 'toneladasX10'))
  if (cantidadOtros >= MAX_POZOS) h.push(error('BR-POZ-004', `La planilla admite hasta ${MAX_POZOS} pozos`, 'geometria'))
  return h
}

export interface DatosCajon {
  nombre: string
  cubicajeM3X10000?: N
  pesoKgX10?: N
}

/** BR-CAJ-001 a 004. `cantidadOtros` es la cantidad de cajones que ya tiene la marea (sin este). */
export function validarCajon(c: DatosCajon, cantidadOtros = 0): Hallazgo[] {
  const h: Hallazgo[] = []
  if (!c.nombre?.trim()) h.push(error('BR-CAJ-001', 'Indique el nombre o número del cajón', 'nombre'))
  for (const [campo, rotulo] of [['cubicajeM3X10000', 'El cubicaje'], ['pesoKgX10', 'El peso']] as const) {
    const v = c[campo]
    if (v != null && !(v > 0)) h.push(error('BR-CAJ-002', `${rotulo}: el valor cargado es ${escalado(campo, v)}; debe ser mayor que 0`, campo))
  }
  // Más de 1,2 t por m³ no es posible con pescado y hielo
  if (c.cubicajeM3X10000 != null && c.pesoKgX10 != null && c.cubicajeM3X10000 > 0 && c.pesoKgX10 / 10 > (c.cubicajeM3X10000 / 10_000) * 1200)
    h.push(advertencia('BR-CAJ-003', `El peso (${num(c.pesoKgX10 / 10)} kg) es demasiado alto para un cubicaje de ${num(c.cubicajeM3X10000 / 10_000)} m³: revise los datos`, 'pesoKgX10'))
  if (cantidadOtros >= MAX_CAJONES) h.push(error('BR-CAJ-004', `La planilla admite hasta ${MAX_CAJONES} cajones`, 'nombre'))
  return h
}

const promedio = (valores: N[]) => {
  const xs = valores.filter((v): v is number => v != null && v > 0)
  return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null
}

/** BR-CAJ-005: peso del cajón (contenido, en gramos) = promedio de los cajones medidos; sin ninguno, `respaldo`. */
export function pesoPromedioCajonG(cajones: { pesoKgX10?: N }[], respaldo: N = null): number | null {
  const p = promedio(cajones.map((c) => c.pesoKgX10))
  return p === null ? (respaldo ?? null) : Math.round(p * 100)
}

/** BR-POZ-006: cajones que equivalen a un pozo = su cubicaje / el cubicaje promedio del cajón; null si falta alguno. */
export function cajonesQueEquivalen(cubicajePozoM3X100: N, cajones: { cubicajeM3X10000?: N }[]): number | null {
  const c = promedio(cajones.map((x) => x.cubicajeM3X10000))
  return c === null || !cubicajePozoM3X100 ? null : Math.round((cubicajePozoM3X100 * 100) / c) || null
}
