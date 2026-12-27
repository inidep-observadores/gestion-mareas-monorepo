// El control largo-peso (BR-SUB-012) se puede desactivar en una marea, como en OBS 2027. En SIGMA queda en el lote.
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import datosMareaService from '../services/datos-marea.service'
import { catalogos } from './catalogos'
import { relacionesDe } from './muestra'

export const CODIGO_ILLEX = '5702150101'

export interface CurvaSexo {
  sexo: 1 | 2
  paramA: string | null
  paramB: string | null
  usados: number
  apartados: number
  diferenciaPct: number | null
}

export const curvasDe = (lote: any): CurvaSexo[] => JSON.parse(lote.mareaDatos?.curvasLargoPeso ?? '[]')

/** Las relaciones con las que se controla el peso de cada ejemplar: las curvas de la marea ganan a la del catálogo. */
export function relacionesDeControl(lote: any, especieId: string | null) {
  const illex = catalogos.value.especies.find((e) => e.id === especieId)?.codigoInidep === CODIGO_ILLEX
  const propias = illex
    ? curvasDe(lote).flatMap((c) => (c.paramA && c.paramB ? [{ sexo: c.sexo, paramA: c.paramA, paramB: c.paramB, tipoMedida: 'LM' }] : []))
    : []
  return [...propias, ...relacionesDe(especieId)]
}

export function useControlLargoPeso(lote: () => any, actualizado: () => void) {
  const elegido = ref<boolean>()
  return computed({
    get: (): boolean => elegido.value ?? lote().mareaDatos?.controlLargoPeso !== false,
    set: (activo) => {
      elegido.value = activo
      datosMareaService
        .controlarLargoPeso(lote().id, activo)
        .then(actualizado)
        .catch((error: any) => toast.error(error?.message || 'No fue posible guardar la opción.'))
        .finally(() => (elegido.value = undefined))
    },
  })
}
