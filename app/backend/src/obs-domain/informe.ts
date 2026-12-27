// GENERADO desde packages/obs-domain: no editar. Las reglas se cambian en OBS 2027 y se traen con scripts/obs-domain.mjs
// Secciones de texto libre del informe final de marea, con los títulos y las indicaciones del modelo del
// INIDEP (Subprograma Observadores a bordo). El editor y el generador del Word las comparten.

export const SECCIONES_INFORME = [
  {
    campo: 'descripcionArtes', numero: 3, titulo: 'Artes de pesca',
    indicacion: 'Describa brevemente las artes de pesca utilizadas, indicando medidas de relinga superior, tipos de portones, materiales y pesos, malleros, copos y sobrecopos en redes de arrastre. En buques poteros indicar número de máquinas simples y dobles, número de poteras por líneas, iluminación, cantidad y potencia. En buques palangreros indicar tipo de palangre, manual o automático, tipo, tamaño y número de anzuelos. En buques tangoneros indicar si se utilizó Disela o algún dispositivo de selectividad.'
  },
  {
    campo: 'operatoria', numero: 5, titulo: 'Descripción de la operatoria de pesca',
    indicacion: 'Describa brevemente las características operativas del buque en tareas de pesca. Distribución diaria de los lances, búsqueda de caladeros, apoyo con instrumental, características de la maniobra, tripulantes en cubierta y en planta.'
  },
  {
    campo: 'tratamientoCaptura', numero: 6, titulo: 'Tratamiento de la captura',
    indicacion: 'Describa el circuito que sigue el pescado desde que es subido a cubierta hasta su ingreso a la planta de producción. Selección de especies y descarte, lugar, criterios de descarte y destino. Descripción de los pozos con medidas y estimaciones de volumen.'
  },
  {
    campo: 'origenDatos', numero: 7, titulo: 'Origen de los datos básicos de cada lance u operación de pesca',
    indicacion: 'Indique las condiciones de trabajo en el puente, acceso al instrumental y a los registros del buque, restricciones de cualquier tipo que afecten la calidad de la información. Procedencia de los datos registrados en los formularios.'
  },
  {
    campo: 'metodologiaEstimacion', numero: 8, titulo: 'Metodología de estimación de captura total y por especie',
    indicacion: 'Describa lo más detalladamente posible la metodología utilizada, incluyendo volúmenes obtenidos y cálculos realizados. En caso de utilizar varias metodologías, indique las condiciones de aplicación de cada una y sus limitaciones y/o errores conocidos. Describa el lugar de trabajo y los elementos disponibles a bordo especificando tipo y marca de balanza, sus condiciones de trabajo y capacidad.'
  },
  {
    campo: 'metodologiaMuestreo', numero: 9, titulo: 'Metodología de selección de muestras, muestreo y submuestreo',
    indicacion: 'En caso de utilizar varias metodologías, indique las condiciones de aplicación de cada una y sus limitaciones y/o errores conocidos. Describa el lugar de trabajo y los elementos disponibles a bordo, y la balanza (como en la sección anterior).'
  },
  {
    campo: 'planta', numero: 10, titulo: 'Planta de procesamiento',
    indicacion: 'Describa en general la planta. Indique las líneas de procesamiento por producto (maquinarias, operarios, control de calidad, etc.). Factores limitantes o cuellos de botella en la producción. Estimación de los factores de conversión y posibles variaciones y/o errores. Selección de material y/o descarte por procesos o por características de los equipos.'
  },
  {
    campo: 'comentariosFinales', numero: 12, titulo: 'Comentarios finales',
    indicacion: 'Comentarios que el observador quiera dejar sobre la marea.'
  }
] as const

export type CampoInforme = (typeof SECCIONES_INFORME)[number]['campo']
export const CAMPOS_INFORME = SECCIONES_INFORME.map((s) => s.campo) as [CampoInforme, ...CampoInforme[]]

/** Cantidad de secciones del informe que ya tienen texto. */
export const seccionesCompletas = (t: Partial<Record<CampoInforme, string | null>> | null | undefined) =>
  CAMPOS_INFORME.filter((c) => t?.[c]?.trim()).length
