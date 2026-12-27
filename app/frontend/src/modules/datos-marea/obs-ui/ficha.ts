// Campos de la ficha del buque (BR-FIC), en el orden y los grupos de OBS 2027.
export type TipoDato = 'texto' | 'entero' | 'escala' | 'dec1' | 'dec2';
export interface DatoFicha { campo: string; etiqueta: string; tipo: TipoDato; sufijo?: string; ancho?: 1 | 2 | 4 }

export const DECIMALES: Record<TipoDato, number> = { texto: 0, entero: 0, escala: 0, dec1: 1, dec2: 2 };

export function gruposDeFicha(fresquero: boolean): { titulo: string; datos: DatoFicha[] }[] {
  return [
    {
      titulo: 'Identificación',
      datos: [
        { campo: 'bandera', etiqueta: 'Bandera', tipo: 'texto' },
        { campo: 'puertoRegistro', etiqueta: 'Puerto de registro', tipo: 'texto' },
        { campo: 'matricula', etiqueta: 'Matrícula', tipo: 'texto' },
        { campo: 'senalDistintiva', etiqueta: 'Señal distintiva', tipo: 'texto' },
        { campo: 'empresa', etiqueta: 'Empresa', tipo: 'texto', ancho: 2 },
        { campo: 'numeroTripulantes', etiqueta: 'Tripulantes', tipo: 'entero' }
      ]
    },
    {
      titulo: 'Casco',
      datos: [
        { campo: 'esloraX100', etiqueta: 'Eslora', tipo: 'dec2', sufijo: 'm' },
        { campo: 'mangaX100', etiqueta: 'Manga', tipo: 'dec2', sufijo: 'm' },
        { campo: 'puntalX100', etiqueta: 'Puntal', tipo: 'dec2', sufijo: 'm' },
        { campo: 'trbX100', etiqueta: 'Tonelaje de registro bruto (TRB)', tipo: 'dec2' },
        { campo: 'trnX100', etiqueta: 'Tonelaje de registro neto (TRN)', tipo: 'dec2' }
      ]
    },
    {
      titulo: 'Motores',
      datos: [
        { campo: 'motorPrincipalHp', etiqueta: 'Motor principal', tipo: 'entero', sufijo: 'HP' },
        { campo: 'motorPrincipalMarca', etiqueta: 'Marca del motor principal', tipo: 'texto', ancho: 2 },
        { campo: 'auxiliaresKw', etiqueta: 'Motores auxiliares', tipo: 'entero', sufijo: 'kW' },
        { campo: 'auxiliaresNumero', etiqueta: 'Cantidad de auxiliares', tipo: 'entero' },
        { campo: 'auxiliaresMarca', etiqueta: 'Marca de los auxiliares', tipo: 'texto' }
      ]
    },
    {
      titulo: 'Bodega y frío',
      datos: [
        { campo: 'bodegaM3X10', etiqueta: 'Capacidad de bodega', tipo: 'dec1', sufijo: 'm³' },
        { campo: 'bodegaTnX10', etiqueta: 'Capacidad de bodega', tipo: 'dec1', sufijo: 't' },
        ...(fresquero ? [{ campo: 'cantidadCajones' as const, etiqueta: 'Cantidad de cajones', tipo: 'entero' as const }] : []),
        { campo: 'sistemaFrio', etiqueta: 'Sistema de frío', tipo: 'texto', ancho: 2 },
        { campo: 'sistemaFrioNumero', etiqueta: 'Cantidad de equipos', tipo: 'entero' },
        { campo: 'capacidadFrioTnDiaX10', etiqueta: 'Capacidad de frío', tipo: 'dec1', sufijo: 't/día' },
        { campo: 'sistemaCamaras', etiqueta: 'Sistema de cámaras', tipo: 'texto', ancho: 2 }
      ]
    },
    {
      titulo: 'Valoración del buque (1 a 4)',
      datos: [
        { campo: 'valCondiciones', etiqueta: 'Condiciones generales', tipo: 'escala' },
        { campo: 'valAcceso', etiqueta: 'Acceso a la información', tipo: 'escala' },
        { campo: 'valOficiales', etiqueta: 'Trato con oficiales', tipo: 'escala' },
        { campo: 'valTripulacion', etiqueta: 'Trato con la tripulación', tipo: 'escala' },
        { campo: 'valObservaciones', etiqueta: 'Observaciones', tipo: 'texto', ancho: 4 }
      ]
    }
  ];
  }
