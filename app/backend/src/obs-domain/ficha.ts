// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Ficha del buque en la marea (BR-FIC): datos generales, medidas, motores y frío que el observador
// relevó a bordo. Todo es opcional; solo se revisa que lo cargado tenga sentido.
import { advertencia, error, escalado, type Hallazgo, num } from './validacion'

type N = number | null | undefined

export interface DatosFichaBuque {
  numeroTripulantes?: N
  esloraX100?: N
  mangaX100?: N
  puntalX100?: N
  trbX100?: N
  trnX100?: N
  motorPrincipalHp?: N
  auxiliaresKw?: N
  auxiliaresNumero?: N
  bodegaM3X10?: N
  bodegaTnX10?: N
  sistemaFrioNumero?: N
  capacidadFrioTnDiaX10?: N
  cantidadCajones?: N
  valCondiciones?: N
  valAcceso?: N
  valOficiales?: N
  valTripulacion?: N
}

const POSITIVOS: [keyof DatosFichaBuque, string][] = [
  ['numeroTripulantes', 'El número de tripulantes'], ['esloraX100', 'La eslora'], ['mangaX100', 'La manga'], ['puntalX100', 'El puntal'],
  ['trbX100', 'El tonelaje de registro bruto'], ['trnX100', 'El tonelaje de registro neto'], ['motorPrincipalHp', 'La potencia del motor principal'],
  ['auxiliaresKw', 'La potencia de los motores auxiliares'], ['auxiliaresNumero', 'El número de motores auxiliares'],
  ['bodegaM3X10', 'La capacidad de bodega'], ['bodegaTnX10', 'La capacidad de bodega'], ['sistemaFrioNumero', 'El número de equipos de frío'],
  ['capacidadFrioTnDiaX10', 'La capacidad de frío'], ['cantidadCajones', 'La cantidad de cajones']
]

/** BR-FIC-001 a 004. */
export function validarFichaBuque(f: DatosFichaBuque): Hallazgo[] {
  const h: Hallazgo[] = []
  // BR-FIC-001: lo que se carga es mayor que 0
  for (const [campo, rotulo] of POSITIVOS) {
    const v = f[campo]
    if (v != null && !(v > 0)) h.push(error('BR-FIC-001', `${rotulo}: el valor cargado es ${escalado(campo, v)}; debe ser mayor que 0`, campo))
  }
  // BR-FIC-002: el neto no supera al bruto
  if (f.trbX100 != null && f.trnX100 != null && f.trnX100 > f.trbX100)
    h.push(error('BR-FIC-002', `El tonelaje neto (${num(f.trnX100 / 100)}) no puede ser mayor que el bruto (${num(f.trbX100 / 100)})`, 'trnX100'))
  // BR-FIC-003: proporciones del casco
  if (f.esloraX100 != null && f.mangaX100 != null && f.mangaX100 >= f.esloraX100)
    h.push(error('BR-FIC-003', `La manga (${num(f.mangaX100 / 100)} m) tiene que ser menor que la eslora (${num(f.esloraX100 / 100)} m)`, 'mangaX100'))
  if (f.mangaX100 != null && f.puntalX100 != null && f.puntalX100 >= f.mangaX100 * 2)
    h.push(advertencia('BR-FIC-003', `El puntal (${num(f.puntalX100 / 100)} m) parece muy grande para una manga de ${num(f.mangaX100 / 100)} m`, 'puntalX100'))
  // BR-FIC-004: valores que se salen de lo habitual en la flota
  if (f.esloraX100 != null && f.esloraX100 > 20_000) h.push(advertencia('BR-FIC-004', `La eslora (${num(f.esloraX100 / 100)} m) supera los 200 m: revise la medida`, 'esloraX100'))
  if (f.numeroTripulantes != null && f.numeroTripulantes > 200) h.push(advertencia('BR-FIC-004', `Hay cargados ${f.numeroTripulantes} tripulantes (más de 200): revise el número`, 'numeroTripulantes'))
  if (f.motorPrincipalHp != null && f.motorPrincipalHp > 20_000) h.push(advertencia('BR-FIC-004', `La potencia cargada es de ${f.motorPrincipalHp} HP (más de 20 000): revise el dato`, 'motorPrincipalHp'))
  h.push(...validarValoracion(f))
  return h
}

/** Tipos de maniobra de los fresqueros (planilla de merluza). */
export const TIPOS_MANIOBRA = ['convencional', 'popero'] as const
export type TipoManiobra = (typeof TIPOS_MANIOBRA)[number]
export const NOMBRE_MANIOBRA: Record<TipoManiobra, string> = { convencional: 'Convencional', popero: 'Popero' }

export const VALORACIONES: [keyof DatosFichaBuque, string][] = [
  ['valCondiciones', 'Condiciones generales'], ['valAcceso', 'Acceso a la información'], ['valOficiales', 'Trato con oficiales'], ['valTripulacion', 'Trato con la tripulación']
]

/** BR-FIC-005: cada valoración del buque va de 1 a 4. */
export function validarValoracion(f: DatosFichaBuque): Hallazgo[] {
  return VALORACIONES.flatMap(([campo, rotulo]) => {
    const v = f[campo]
    return v != null && !(Number.isInteger(v) && v >= 1 && v <= 4) ? [error('BR-FIC-005', `${rotulo}: la valoración cargada es ${v}; debe ser de 1 a 4`, campo)] : []
  })
}

/** Valoración final del buque: promedio de las cuatro (como la planilla de fresqueros); null si falta alguna. */
export function valoracionFinal(f: DatosFichaBuque): number | null {
  const v = VALORACIONES.map(([c]) => f[c])
  return v.every((x) => x != null) ? (v as number[]).reduce((a, b) => a + b, 0) / v.length : null
}
