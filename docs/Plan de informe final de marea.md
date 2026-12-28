# Plan de informe final de marea

Estado: **fases A a F programadas, a revisar** (27/12/2026). Objetivo: que SIGMA genere, desde una marea consolidada, el informe final en Word que hoy genera ControlMareas para arrastre y palangre, y sumar calamar.

Fuentes, en `ControlMareas.App`: `Services/MareaReportService.cs` (armado, tablas y gráficos), `MareaSummaryService.cs` (cálculos), `MareaSummaryNarrativeBuilder.cs` (textos), `MapRenderingService.cs` (mapa) y `Resources/Templates/Portada_informe.docx` (plantilla). Ejemplos: `ejemplos/plantilla_informe.docx` e `Informe_Marea_3626.docx`.

## 1. Cómo funciona hoy en ControlMareas

### 1.1 Estructura

| Parte | Contenido | Origen |
|---|---|---|
| Portada | Año actual, marea, palabras clave, «Preparado por». El número y la fecha de aprobación (`XXX-XX`) quedan para completar al protocolizar | Plantilla con marcadores |
| Encabezado y pie | Logo e institución; «Marea año/número – Informe de Marea» y página | Plantilla |
| Cabecera técnica | Marea, fechas de cada etapa, **código** del observador, **código** del buque, eslora, potencia, tipo de buque | Datos |
| Resumen | Texto generado (1.2) | Datos |
| Aves y mamíferos, aleteo, habitabilidad | `{Especificar}` | A mano |
| Palabras clave | Tipo de buque y pesquería | Datos |
| Artes de pesca | Denominación; características `{Describir en base al Modeinfo}` | Datos y a mano |
| Metodología de captura, estimación y producción | `{Describir en base al Modeinfo}` | A mano |
| Resultados, **uno por etapa** | Captura por especie, captura por área, producción, mapa, frecuencias de longitudes | Datos |

Usa Times New Roman, tablas con cuadrícula, encabezado gris repetido en cada hoja y números con coma decimal. No se genera si alguna etapa no tiene fecha de arribo. El archivo se llama `Inf_MAR_DIOYT_{año actual}_{Apellido}{Inicial}_{año}_{nro}_{código de buque}.docx`.

### 1.2 Texto del resumen

1. Cantidad de viajes y sus fechas.
2. Captura total, % de descarte, lances y días de pesca.
3. Especies objetivo: las que suman **≥ 20 % de la producción** de la marea, con captura y descarte. En una línea si es una, en lista si son varias.
4. Un párrafo por viaje: cuadrados estadísticos, el de más lances y el de mayor captura (en una sola frase si coinciden), captura, descarte, lances, días, especie objetivo de la etapa y especies secundarias. Una secundaria entra si es ≥ 20 % de la producción de la etapa; la **merluza común entra siempre si el objetivo es langostino**.
5. Muestras por especie, separando captura y descarte.

Cambia con singular y plural, descarte nulo, parcial o total, y una o varias etapas. Con **prospección**, los títulos pasan de «VIAJE n» a «ETAPA n (PROSPECCIÓN / COMERCIAL)»; si además faltan puertos intermedios, varias etapas se agrupan en un viaje con el detalle de cada una.

### 1.3 Tablas

| Tabla | Arrastre | Palangre |
|---|---|---|
| Por especie | Kilos, descarte, %, lances, días, horas; totales | Captura, piezas, descarte, lances, días, horas, captura y piezas cada mil anzuelos; totales |
| Por área (cuadrado de 1°) | Las mismas columnas, sin totales | Las mismas, con totales |
| Producción | Especie, producto, categoría, kilos, factor | Igual |

Las horas son inicio a fin del lance en arrastre, y fin de filado a inicio de virado en palangre. El área es la posición inicial en arrastre y la de **fin de virado** en palangre.

### 1.4 Frecuencias de longitudes

- Una sección por especie y tipo de muestra (captura o descarte) con **10 ejemplares o más**, ordenadas por kilos capturados y cada una en su hoja.
- Tabla: media, desvío, porcentaje, N, ΣX, ΣX² y % bajo la talla de juvenil, por sexo y total.
- Si un sexo tiene menos de 10 ejemplares se informa solo el total, salvo en langostino.
- Gráfico de **líneas suavizadas** en blanco y negro: frecuencia relativa sobre el total de la muestra, trazo distinto por sexo, línea vertical en la talla de juvenil, eje en mm para langostino y en cm para el resto.

### 1.5 Mapa

Uno por etapa: tierra `#99CCCC`, grilla de 1°, marco con marcas cada 10′, rótulos «LS / LW», isobatas de 100, 200 y 1000 m, ZEE, vedas y demás capas, puertos con círculo rojo y nombre, y un punto negro por lance. El encuadre se ajusta a los lances en grados pares, llega siempre a 66° O y mide al menos 8° × 4°.

## 2. Qué tiene SIGMA

Ya hay un informe (`datos-marea/reports/informe-word.service.ts`), pero es una versión simplificada que **no respeta el formato**:

| Tema | SIGMA hoy | ControlMareas |
|---|---|---|
| Portada, encabezado y pie | Texto armado por código | Plantilla institucional |
| Observador y buque | Nombre | Código interno |
| Resumen | Una oración | Texto completo |
| Tablas | Sin horas, días ni piezas; nombre vulgar | Las de 1.3, con nombre científico |
| Palangre | Tablas de arrastre y posición inicial | Tablas propias y fin de virado |
| Tallas | Barras de color, mezcla captura y descarte, sin estadísticas | Las de 1.4 |
| Mapa | Faltan capas (1000 m, vedas, ZEE-50m, mar territorial); otros colores y rótulos | El de 1.5 |
| Prospección | No la distingue | Sí |

**Datos incompletos:** de 513 buques activos, 283 tienen código interno, 363 eslora y 281 potencia (base de desarrollo). En la cabecera esos huecos quedan como marcador y se avisan al generar.

**Lo que ya sirve:** las tablas definitivas tienen casi todos los datos; `obs-domain` ya calcula capturas, cuadrícula, juveniles, reposo del palangre y clasificaciones de calamar; están las capas del mapa, `docx`, el canvas y la conversión a PDF (Gotenberg); y el flujo de aprobación recibe el Word terminado.

**Ventaja nueva:** el observador ya escribe en OBS 2027 los textos de artes, operatoria, estimación, muestreo y planta. ControlMareas no los tenía y por eso dejaba marcadores.

El informe final que genera OBS 2027 es otro documento (el del observador). De él se aprovecha el modo de describir el arte de poteras.

## 3. Defectos de ControlMareas que no conviene copiar

1. «Descarándose» en lugar de «descartándose», en cuatro frases.
2. En palangre, las tablas ubican el lance por fin de virado, pero **el resumen usa el inicio**: pueden citar cuadrados distintos.
3. **«Suma X2» no es la suma de cuadrados**: calcula (Suma X)² / (N − 1). Viene de `obsdist.PRG` (`bm = pm/(sm-1)`, `gm = pm*bm`) y ControlMareas lo copió. Las 15 filas del informe de ejemplo coinciden con esa fórmula; con N = 842 y Suma X = 28.421 informa 960.468, cuando la suma real ronda 989.400. Diferencia en el ejemplo: 1,6 % a 7,2 %.
4. Si un producto tuvo dos factores de conversión, muestra solo el primero.
5. Si falla el mapa o un gráfico, lo omite **sin avisar**.
6. ControlMareas usa para el gatuzo el código `7105010101`, que en el catálogo es el **escalandrún**; el del gatuzo es `7106020201`. El mismo error está en la relación largo-peso del catálogo de OBS 2027 (`0,002; 3,1913`, asignada al escalandrún; el gatuzo no tiene ninguna). Además, `obs-domain` no tiene la talla de juvenil de la centolla (11 cm, `5139440101`).
7. El ejemplo guardado dibuja machos con trazo cortado y hembras continuo; el código actual, al revés.

## 4. Diseño propuesto

**Plantilla real más contenido generado.** Se copia `Portada_informe.docx` al backend, se le agrega un marcador `{Cuerpo}` al final y se completa con `patchDocument` de `docx`, que ya está instalada. Probado: reemplaza los marcadores de la portada y del pie, e inserta texto, tabla e imagen conservando el encabezado. Así la portada se puede actualizar sin programar.

```
datos-marea/informe-final/
  datos-informe.ts        consulta → objeto simple, sin formato
  calculos.ts             especies, áreas, producción, tallas, viajes
  narrativa.ts            párrafos del resumen
  cuerpo/                 cabecera, tablas y secciones por etapa
  grafico-tallas.ts       curvas sobre canvas
  mapa-lances.ts          mapa (reemplaza al actual)
  informe-final.service.ts
  plantillas/portada-informe.docx
```

- Cálculos y textos son **funciones puras con tests**. Cada arte aporta sus columnas y su esfuerzo; el resto es común.
- Los gráficos se dibujan directamente en canvas, no con Chart.js, para reproducir trazo y suavizado.
- La imagen Docker no tiene Times New Roman ni Arial: se agrega Liberation, de medidas equivalentes, para el mapa y los gráficos.
- Si falta un dato o falla una imagen, el informe se genera, lo señala y lo avisa en pantalla.
- Nada se inventa: lo que no está cargado queda como marcador visible.

## 5. Calamar (a validar)

ControlMareas no lo contempla: esto es una propuesta, no un formato institucional conocido.

| Sección | Propuesta |
|---|---|
| Resumen | Igual, más días sin pesca con su motivo y horas de pesca |
| Arte | Máquinas simples y dobles, poteras por línea, distancia y lámparas, redactado desde los datos |
| Por especie y por área | Columnas de arrastre más kg por línea y hora |
| Producción | Producto y clasificación, cantidad de blocks y kilos |
| Longitudes | Largo de manto en mm por sexo, solo de muestras biológicas; los blocks, aparte y sin sexo |
| Madurez | Ejemplares por estadío y sexo |
| Mapa | Igual, un punto por lance |

Las muestras de calamar de los **arrastreros** entran en el informe de arrastre, con largo de manto en mm.

## 6. Fases

Con parada para revisión al final de cada una.

| Fase | Contenido | Terminada cuando |
|---|---|---|
| A. Cálculos y resumen | Datos, cálculos y narrativa de arrastre y palangre, con prospección y varias etapas | Los tests cubren cada variante y las cifras coinciden con un informe de referencia |
| B. Documento de arrastre | Plantilla, cabecera, secciones y tablas | Se compara hoja por hoja con el de ControlMareas |
| C. Gráficos y mapa | Curvas de tallas, estadísticas y mapa | Comparación visual lado a lado |
| D. Palangre | Tablas por anzuelos y fin de virado | Ídem, con la marea real |
| E. Calamar | La propuesta de la sección 5 | Informe de muestra enviado al Programa Cefalópodos para ajustar |
| F. Pantalla y cierre | Diálogo previo, avisos, nombre de archivo, fuentes en Docker, retiro del informe actual | Descarga completa en los tres artes |

**Cómo comparar:** la misma marea por los dos caminos. Los DBF de la 36/2026 están en `ejemplos/Entrada`; hay que ver si OBS 2027 los importa bien para llevarlos a SIGMA. El informe de ejemplo es de una versión anterior del generador, así que hay que volver a generarlo con la actual.

## 7. Decisiones tomadas (27/12/2026)

| # | Tema | Decisión |
|---|---|---|
| 1 | Observador y buque | Por **código interno**, como ControlMareas. Si falta, queda el marcador y se avisa |
| 2 | «Preparado por» | Se elige al generar, **solo** entre el usuario conectado y quien consolidó la corrección |
| 3 | Textos del observador | Se incluyen como base; el revisor los ajusta en Word |
| 4 | Aves y mamíferos, aleteo y habitabilidad | Se preguntan antes de generar y se guardan con la marea (migración nueva) |
| 5 | «Suma X2» | **Suma real de cuadrados** (cantidad × talla²). Difiere de los informes anteriores |
| 6 | Trazo en los gráficos | Hembras cortado, machos continuo |
| 7 | Cuadrado del palangre en el resumen | Fin de virado, igual que en las tablas |
| 8 | Juveniles | Se suma la centolla en OBS 2027 y se trae a SIGMA. El gatuzo es `7106020201` (verificado en el catálogo) |
| 9 | Calamar | Se programa la propuesta de la sección 5 y el Programa Cefalópodos la ajusta sobre un informe de muestra |
| 10 | Copia en SIGMA | No: solo descarga; se sube al aprobar, como hoy |
| 11 | Excel y PDF de resumen | Después; fuera de este plan |

**Lo que hace falta del usuario:** un informe **aprobado** de arrastre y uno de palangre, para comparar con lo que realmente se protocoliza y no solo con lo que sale del generador.

## 8. Fase A: lo programado (27/12/2026)

En `app/backend/src/datos-marea/informe-final/`, todavía sin conectar con la pantalla ni con el endpoint (fase F):

| Archivo | Contenido |
|---|---|
| `tipos.ts` | Datos del informe, sin formato ni base |
| `datos-informe.ts` | Lleva la marea consolidada a esos datos y junta los avisos |
| `calculos.ts` | Tablas por especie, área y producción, tallas, viajes y resumen |
| `narrativa.ts` | Párrafos del resumen, con negrita y cursiva |
| `informe-final.spec.ts` | 14 pruebas |

**Comprobación con la marea 36/2026** (DBF de ejemplo de ControlMareas, arrastre, 3 viajes), comparada con `Informe_Marea_3626.docx`: coinciden las capturas, descartes, lances, días y horas por especie y por área, los totales por viaje, el texto de los cuadrados y las estadísticas de tallas de la merluza (salvo «Suma X2», que ahora es la suma real). La comparación fue una prueba temporal, con la especie objetivo y las fechas de cada viaje puestas a mano; no queda en el repositorio. Diferencias:

- El total de la marea sale 596.425 kg y el informe dice 596.424 (redondeo de 596.424,5).
- El informe de ejemplo dice «en 5 lances **durante 2 días**» en el cuadrado destacado y rotula «Sin determinar sexo» las tallas sin sexo. El código actual de ControlMareas no hace ninguna de las dos cosas, y se siguió el código.
- La producción de rayas figura como «Rajidae» (nombre del catálogo) en lugar de «Raja sp.».

**Cambios respecto de ControlMareas:** «descartándose» (decía «descarándose»); si no hay cuadrados no queda una frase cortada; la producción muestra todos los factores usados; las muestras de producción no se cuentan como de captura; las tallas se omiten con menos de 10 ejemplares, como antes.

**Falta:** un informe aprobado de arrastre y otro de palangre para comparar (no hay ejemplo de palangre), y la talla de juvenil de la centolla (fase C).

## 9. Fase B: el documento de arrastre (27/12/2026)

| Archivo | Contenido |
|---|---|
| `assets/portada-informe.docx` | La portada actual de ControlMareas, con el marcador `{Cuerpo}` en lugar de su último párrafo vacío |
| `informe-final/documento.ts` | Cabecera técnica, secciones, etapas y nombre del archivo |
| `informe-final/tablas.ts`, `word.ts` | Tablas y piezas de Word comunes |

Se generó la marea 36/2026 y se revisó convertida a PDF con Gotenberg (10 hojas); no se abrió en Word. Para la portada se comparó con la plantilla sin completar: la línea «Aprobado el…» se ve cortada en ambas al convertirla. El informe de ejemplo es de una versión anterior (15 hojas), así que **la comparación hoja por hoja sigue pendiente** de uno generado con la versión actual.

**Marcadores que quedan:** `{Mapa del área de pesca}` y `{Gráfico de frecuencias de longitudes}` (fase C); aves y mamíferos, aleteo y habitabilidad (se preguntan en la fase F).

**Textos de quien observó:** `descripcionArtes` va en «Características generales»; operatoria, tratamiento de la captura, planta, origen de los datos, estimación, muestreo y comentarios finales van seguidos en «Metodología», sin subtítulos.

**Como ControlMareas:** números con dos decimales en las tablas; «VIAJE n» sin salto de hoja propio; códigos con separador de miles.

**Distinto:** la fila de totales por especie trae las horas; las estadísticas de tallas están en esta fase (no en la C); si falta la fecha de arribo se genera con marcador y aviso, en lugar de no generarse.

**Conexión anticipada de la fase F (27/12/2026):** el botón «Informe Word (.docx)» de una marea consolidada genera este documento si el arte es arrastre (`informe-final.service.ts`); palangre y calamar siguen con el anterior. Todavía: «Preparado por» es siempre el usuario conectado, los avisos solo quedan en el registro del servidor y el archivo conserva el nombre anterior.

## 10. Fase C: gráficos y mapa (27/12/2026)

| Archivo | Contenido |
|---|---|
| `informe-final/grafico-tallas.ts` | Curvas suavizadas: machos continua, hembras cortada, total según el caso, línea de juvenil |
| `informe-final/mapa-lances.ts` | Mapa de cada etapa, con las capas de `assets/geojson` |
| `informe-final/lienzo.ts` | Letras de los dibujos |

Portados de `RenderFrequencyChart` y `MapRenderingService` actuales, con las mismas medidas, colores y orden de capas. Se compararon a la vista con los del informe de ejemplo (marea 36/2026, 14 hojas): coinciden en estilo; el ejemplo, de una versión anterior, encuadra el mapa de otra forma y rotula «totales» en lugar de «Total». El mapa anterior (`reports/mapa-grafico.service.ts`) sigue para palangre y calamar.

**Pendiente:**
- ~~Talla de juvenil de la centolla~~: **70 mm, machos y hembras** (commits `ab19354` y `dc1e460` de OBS 2027). Corrige la decisión 8: 110 mm es la talla mínima comercial de los machos, no la de juvenil. ControlMareas usa 70 mm en el Excel y 110 mm en el Word.
- **Fuentes en Docker** (fase F): la imagen no tiene Arial ni Times New Roman; agregar `font-liberation`. Sin eso, en el servidor los textos de los dibujos saldrían con otra letra.

## 11. Fase D: palangre (27/12/2026)

El botón del informe genera ya el nuevo en **arrastre y palangre**; calamar sigue con el anterior.

- Tablas por especie y por área con piezas y rendimiento por mil anzuelos, con totales en las dos. El área es la del fin del virado y las horas, el reposo (fin del filado → inicio del virado). El resto del documento es común con arrastre.
- **Diferencia a propósito:** esas tablas van en letra de 9 puntos (ControlMareas, 11), porque con nueve columnas los números se cortaban en dos renglones.
- Si a un lance le faltan los anzuelos, se avisa: los rendimientos quedarían sobrestimados.
- Muestra revisada con los DBF de palangre de prueba de OBS 2027 (marea 77, 16 lances). **Pendiente:** compararla con un informe de la misma marea generado por ControlMareas.

## 12. Fase E: calamar (27/12/2026)

El botón del informe genera el nuevo en **las tres artes**. El de calamar sigue la propuesta de la sección 5 y **debe revisarlo el Programa Cefalópodos**.

| Parte | Qué lleva |
|---|---|
| Resumen | Como en arrastre, más horas de pesca y días sin pesca por motivo |
| Arte | Máquinas, poteras por línea, distancia y lámparas, redactados desde la ficha, y el texto de quien observa |
| Por especie y por área | Columnas de arrastre más kg por línea y hora (captura / suma de líneas × horas) |
| Producción | Producto, clasificación, blocks y kilos |
| Longitudes | Largo de manto en mm por sexo, de las muestras biológicas |
| Madurez | Ejemplares por estadío (1 a 8) y sexo |
| Blocks | Por producto y clasificación: blocks y ejemplares medidos, largo medio, mínimo y máximo (cm), sin sexo |

El código propio está en `informe-final/calamar.ts`. En el gráfico, si el rango de tallas es muy ancho los rótulos del eje van de 10 en 10 o más.

Muestra revisada con una marea inventada (no hay una real a mano).

**Curva de tallas:** el calamar se dibuja en clases de 10 mm, con cada punto en el centro de su clase (decisión del 27/12/2026); la tabla de estadísticas sigue calculándose con la talla en mm.

## 13. Fase F: pantalla y cierre (27/12/2026)

- El botón «Informe final (.docx)» abre un diálogo con los faltantes, «Preparado por» (quien genera o quien consolidó) y las tres preguntas. Las respuestas se guardan en `respuestas_informe`, colgada de la marea y no de sus datos definitivos, que se rehacen al consolidar.
- Rutas `GET` y `POST /datos-marea/marea/:mareaId/informe-final`. El archivo lleva el nombre institucional. Como SIGMA guarda el nombre en un solo campo, se toma como apellido lo que precede a la coma o, sin coma, la última palabra.
- Si no se puede dibujar el mapa o un gráfico, el informe sale con un marcador y la pantalla lo avisa.
- Imagen Docker: suma `font-liberation`. **Sin verificar:** la imagen no se construyó.
- Se quitó el informe anterior (`reports/informe-word.service.ts` y `mapa-grafico.service.ts`).
- **Al desplegar:** aplicar la migración `20261227160000_respuestas_informe`.

**Prueba en la app (27/12/2026)**, con una copia de la base de desarrollo y una marea de arrastre consolidada: diálogo, descarga, nombre, respuestas guardadas, autor doble y 8 hojas revisadas. Para consolidarla se quitaron en la copia las filas con errores. Se corrigieron los códigos de observador y buque (van sin separador de miles) y «Tipo de buque», que ahora es el de la marea y no el código del padrón.
