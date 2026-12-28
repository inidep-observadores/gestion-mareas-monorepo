# Plan: corrección de mareas de OBS 2027 en SIGMA

**Estado:** en curso. Fases 0 a 9 hechas; la 10 (calamar), hecha y aprobada (ver «Avance»).
**Fecha:** 26/12/2026. **Base:** SIGMA `e0544917`, OBS 2027 `0.43.0` (formato de archivo 4).

El análisis inicial se hizo leyendo y comparando código y esquemas, sin ejecutar nada.

## 1. Objetivo

Exportar una marea desde OBS 2027, importarla en SIGMA vinculada a su marea, validarla, corregir cualquier registro y exportarla corregida para que OBS 2027 pueda volver a importarla. Para **arrastre, palangre y calamar**.

Los requisitos funcionales (`IC-…`) y los criterios de aceptación están en `docs/integracion-sigma/importacion-y-correccion.md` de OBS 2027.

## 2. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Migración existente | No está en producción. Se agrega una migración nueva encima |
| Reglas y cálculos | Una única fuente en `packages/obs-domain`, sincronizada desde OBS. Un script genera las copias de backend y frontend, y un test falla si difieren. El despliegue no cambia |
| Archivos aceptados | Versión 2 en adelante, con firma válida. La versión 1 se rechaza |
| Exportación | En corrección (con aviso de estado intermedio) y consolidada |
| Historial | Formato **5**: historial del observador intacto, más una lista aparte `correcciones` con origen SIGMA y sin nombre del técnico |
| Quién ve el historial del observador | Coordinador y administrador |
| Cabecera distinta | Se confirma con motivo. El archivo corregido lleva año, número y buque de SIGMA, y conserva el identificador original de OBS |
| Catálogos | Los productos propios quedan asociados a la marea, automáticamente. Lo demás se concilia a mano antes de corregir |
| Edición | Hay que tomar la marea para editarla |
| Consolidación | Cero errores y cada advertencia aceptada con su motivo. Es más estricto que `IC-CON-01`: se actualiza el requisito |
| Funciones auxiliares | Se incluyen teclado y alta continua |
| Fuera de alcance | Escala Beaufort, presión en mmHg, altas sin salir del formulario, croquis y cubicador, dictado por voz |
| Pantallas | Escritorio para corregir; consulta en el teléfono |
| Orden | Arrastre, palangre, calamar |
| Repositorio OBS 2027 | Cambios acotados, consultados antes |
| Archivos de prueba | Los exporta el usuario desde OBS 2027 0.43 |

## 3. Diagnóstico

### 3.1 Qué se conserva

El área de trabajo `import` separada de las tablas definitivas, la recepción con SHA-256, tomar, liberar y reasignar, el historial por campo, las acciones masivas, la consolidación, la reapertura, los informes y la mayoría de las tablas de arrastre y palangre. No hace falta empezar de nuevo.

### 3.2 Problemas que cortan el circuito

1. **No se puede importar ninguna marea actual.** SIGMA exige versión 1 y OBS exporta la 4.
2. **OBS rechaza lo que SIGMA exporta**: versión 1, sin firma y con secciones faltantes.
3. **Los identificadores no vuelven.** SIGMA exporta los suyos, no los de OBS: al reimportar se crearían artes y especies duplicados. El `marea.id` original ni siquiera se guarda.
4. **Solo se exporta lo consolidado**, nunca lo que está en corrección.
5. **La conciliación de catálogos no tiene pantalla** y, además, guarda la equivalencia sin aplicarla a los registros.

### 3.3 Base de datos

| Falta | Detalle |
|---|---|
| Modelos (definitivo y de importación) | `LancePotera`, `ArtePoteras`, `LamparaPotera`, `JornadaSinPesca`, `CategoriaBlock`, `CambioDato`, `EspecieFrecuente` |
| `Muestra` | `fechaToma`, `horaToma`, `sinMedidasSexuales` |
| `Submuestra` | `nidamentalMm`, `hectocotiloTotalMm`, `hectocotiloSinVentosasMm` |
| `MareaProducto` | `categorias`, `enDesuso` |
| `ProductoPesquero` | `propio` |
| Lote | Identificador original de la marea y del catálogo de cada fila |
| Semilla | 2 productos (20 en SIGMA, 22 en OBS) |

### 3.4 Errores del motor de corrección

- **Deshacer** ignora altas, bajas y cambios de tallas. En la conversión de descartes y el desplazamiento de fechas restaura solo una parte y deja datos incoherentes.
- Se puede editar sin haber tomado la marea.
- Se aceptan nombres de campo arbitrarios. Ya causa un problema: el lance de palangre envía `cantidadTramos` y `anzuelosTotales`, que no existen (son `tramosLineaMadre` y `anzuelosTotal`).
- El formulario de submuestra usa campos que no existen (`largoMm`, `pesoTotalG`, `replecion`, en vez de `largoTotalMm`, `pesoTotalGX10`, `replecionGastrica`): no muestra largo, peso ni repleción, y no se pueden guardar.
- Un lance se guarda en tres llamadas separadas (lance, arte, capturas): si una falla, queda a medias.
- Se puede borrar una red, un palangre, un producto o un lance que otros registros usan.
- Consolidar completa con la fecha de hoy si falta una fecha.
- Un archivo ya recibido se rechaza aunque su lote se haya reemplazado o desestimado.
- No se pueden editar estadíos, contenido gástrico ni equipos.
- Los tests dependen de rutas locales y pasan en silencio si los archivos no están.

### 3.5 Validaciones

Las copias de las reglas estaban atrasadas (resuelto en la fase 1). No se aplican en SIGMA: las 21 reglas de calamar; las de red, palangre de la marea, especies repetidas, ficha del buque, equipos, pozos, valoración, proporción de sexos, factor de captura y categorías propias; ni varios controles generales (producción fuera de etapa, días faltantes, peso de cajón, blocks muestreados).

### 3.6 Formularios

| Formulario de OBS | Estado en SIGMA | Trabajo |
|---|---|---|
| Lance de arrastre | Parecido | Errores en cada campo y salto desde el panel, teclado y máscaras, totales de descarte y muestra, minimapa con los demás lances |
| Lance de palangre | Mínimo | **Rehacer**: faltan fin de filado, inicio de virado, ambiente, línea madre, anzuelos con y sin carnada, carnada y elección del palangre |
| Lance de calamar | No existe | **Nuevo** |
| Grilla de captura | Parcial | Alinear métodos (kg, %, muestra), piezas en palangre y totales |
| Muestra de tallas | Parcial | Falta la grilla por **estadío** (la casilla está, la grilla no) |
| Muestra de calamar | No existe | **Nuevo**: un renglón por ejemplar |
| Submuestra | No funciona | Corregir los campos (punto 3.4) y agregar contenido gástrico |
| Marea | Casi completo | Alinear distribución y validaciones |
| Etapa | Parcial | Faltan capitán, oficiales, combustible, maniobra, marea del buque y comentarios |
| Red | Mínimo | Faltan mallas por sección, hilo, portones, copo, sobrecopo y dispositivo |
| Palangre de la marea | Mínimo | Faltan tipo, material, brazolada, separación, anzuelo y observaciones |
| Poteras y lámparas; día sin pesca | No existen | **Nuevos** |
| Producción, cajas y bolsas del día | Parcial | Alinear; faltan el cambio de factor durante la marea y las categorías propias |
| Blocks de calamar | No existe | **Nuevo** |
| Ficha del buque | Parcial | Completar campos |
| Equipos | No existe | **Nuevo** |
| Pozos y cajones | Solo lectura | Editar valores numéricos; el croquis viaja intacto |
| Bitácora | Alta y baja | Agregar edición |

## 4. Fases

Cada fase termina con sus tests en verde y una revisión suya antes de seguir. **Hito principal: al cerrar la fase 5, el circuito completo funciona para los tres artes**, aunque los formularios todavía no estén alineados.

### Fase 0. Preparación
- Traer a la rama los 13 commits nuevos de `develop`.
- Ejecutar compilación, tipos y tests en ambos repositorios, y anotar el punto de partida.
- Recibir los tres archivos reales y guardarlos en una carpeta ignorada por git. Los tests avisan si faltan, en vez de pasar en silencio.
- Definir la clave de firma como variable de entorno de SIGMA. Se entrega en privado y no se escribe en el repositorio.

**Listo cuando:** se sabe qué funciona hoy y están los tres archivos.

### Fase 1. Reglas compartidas
- Crear `packages/obs-domain` con la versión 0.43.0 y sus tests.
- Script de sincronización (OBS → `packages/` → backend y frontend) que registra versión y commit de origen, y test que detecta ediciones a mano.
- Reemplazar las dos copias actuales. Los retoques propios que sigan haciendo falta van fuera del paquete.

**Listo cuando:** los tests del dominio pasan en SIGMA y no quedan copias editadas.

### Fase 2. Base de datos
- Migración nueva con todo lo del punto 3.3, en `import` y en `public`.
- Guardar en cada lote los identificadores originales de OBS.
- Actualizar la semilla de catálogos.
- Test que compara el esquema de SIGMA con el JSON Schema del contrato y falla si falta un campo.

**Listo cuando:** la migración corre sobre una base vacía y sobre la de desarrollo, y no hay diferencias con el contrato.

### Fase 3. Formato 5 en OBS 2027
- Lista `correcciones`: registro, campo, valor anterior, valor nuevo, fecha y origen. Tabla nueva con su migración.
- OBS exporta e importa la versión 5 y sigue leyendo de la 2 a la 4. Al reexportar conserva las correcciones.
- Regenerar el contrato, archivar el esquema 4 y corregir la documentación desactualizada (estado de la versión 4 y ubicación del descarte de producción).
- El mecanismo se documenta solo en `docs/`, según las reglas de ese repositorio.

**Listo cuando:** OBS exporta e importa una marea 5 sin pérdida.

> Una marea corregida solo se podrá abrir con la versión nueva de OBS 2027. Hay que publicarla antes de devolver mareas a los observadores.

### Fase 4. Importación
- Verificar la firma sobre el archivo recibido, antes de guardar nada, y validar contra el esquema de su versión (2 a 5).
- Cargar los tres artes, el historial y las especies frecuentes.
- Productos propios asociados a la marea. **Pantalla de conciliación** para el resto, que aplica la equivalencia a los registros y la recuerda.
- Permitir volver a recibir un archivo cuyo lote fue reemplazado o desestimado.
- Resumen de lo importado, con errores y advertencias.

**Listo cuando:** los tres archivos reales entran completos, y se rechazan con un mensaje claro los alterados, los de versión 1 y los desconocidos.

### Fase 5. Exportación e ida y vuelta
- Un único exportador para datos en corrección y consolidados: versión 5, firmado, con los identificadores de OBS y la cabecera de SIGMA.
- **Prueba de ida y vuelta por arte**: importar y exportar sin corregir da los mismos datos, salvo `generado`, `aplicacion`, `firma` y la cabecera si difería.
- Prueba con el importador real de OBS: la acepta, reemplaza la marea correcta y no crea catálogos duplicados.

**Listo cuando:** ambas pruebas pasan para los tres artes.

### Fase 6. Validación completa
- Aplicar todas las reglas `BR-…` y los controles generales de `consistencia.ts`, con los mismos códigos, niveles y textos.
- Test que compara, marea por marea, los errores y advertencias de SIGMA con los de OBS, y los cálculos con `capturas[].calculado`.
- Cada problema indica el registro y el campo, para poder saltar a él.

**Listo cuando:** los resultados coinciden para los tres archivos reales. Si se conserva la regla propia `CM-PAL-001`, se informa aparte.

### Fase 7. Motor de corrección
- Exigir la toma de la marea para toda edición.
- Guardar cada formulario completo en una sola transacción.
- Lista cerrada de campos editables por tabla, con tipos y rangos.
- Agrupar los cambios de una misma operación y **deshacerla entera**, incluidas altas, bajas, tallas y acciones masivas.
- Impedir borrar lo que está en uso, indicando dónde. Al borrar un lance, mostrar qué se pierde y pedir confirmación.
- Habilitar estadíos, contenido gástrico, equipos y todo lo de calamar.
- Acciones masivas que faltan: unificar redes y palangres (`IC-MAS-02`) y cambiar un factor (`IC-MAS-03`).

**Listo cuando:** cada tipo de operación se hace, se deshace y deja la marea idéntica.

### Fase 8. Base de formularios, partes comunes y arrastre
- **Componentes base** con el estilo de SIGMA: campo con unidad y error, catálogo, fecha, hora, coordenada, opciones, panel de validación y ventana.
- **Comportamiento común**, equivalente a `useFormulario` de OBS: foco, Enter, coma decimal, errores en el campo, confirmación de advertencias, alta continua y aviso de descarte.
- Marea, etapas, red, lance de arrastre, grilla de captura, muestra con estadíos, submuestra, producción, ficha, equipos, pozos y bitácora.
- Dividir los componentes grandes (`TabProduccionControl` tiene 1.155 líneas).

**Listo cuando:** una marea real de arrastre se corrige de punta a punta y usted aprueba cada formulario comparado con el de OBS, en claro y oscuro.

### Fase 9. Palangre
Palangre de la marea, lance rehecho, captura con piezas y producción por bolsas. **Listo cuando:** lo mismo, con una marea real de palangre.

### Fase 10. Calamar
Poteras y lámparas, lance, día sin pesca, muestra por ejemplar, producción por blocks y sus muestreos. **Listo cuando:** lo mismo, con una marea real de calamar.

### Fase 11. Cierre
- Consolidación de los tres artes, con cada advertencia justificada y sin completar datos faltantes.
- Historial del observador, solo para coordinador y administrador.
- Revisar que los informes existentes (Word, mapa, otolitos) sigan correctos.
- Los siete criterios de aceptación, documentación y ensayo de la migración sobre una copia de producción.

## Avance

**Fase 0 (26/12/2026).** Rama al día con `develop`. Punto de partida: OBS 2027, 770 tests en verde; SIGMA, 369 de 370 en el backend (fallaba el del ejemplo, por ser formato 4) y 125 en el frontend. Los tests del módulo ya no dependen de rutas locales: las mareas reales van en `test-data/obs2027/` (ignorada por git) y su falta se informa como pendiente. La clave de firma se define en `OBS2027_CLAVE_FIRMA`. **Falta:** recibir los tres archivos reales.

**Fase 1 (26/12/2026).** Reglas 0.43.0 en `packages/obs-domain`, con copias generadas por `scripts/obs-domain.mjs` y un test que detecta ediciones a mano. Se descartó el único retoque propio de SIGMA (dos mensajes de la muestra de langostino), para coincidir con los textos de OBS. Las reglas nuevas están disponibles, pero aplicarlas al validar es la fase 6.

**Fase 2 (26/12/2026).** Migración `20261226203000_obs2027_calamar_y_contrato_v4`, con todo lo del punto 3.3 y además:
- Una marea admite el mismo producto con **dos factores** (SIGMA lo impedía y OBS lo permite cuando el factor cambia durante la marea).
- **Productos propios**: pertenecen a una marea y se borran con ella. Su código puede repetirse entre mareas, no en el catálogo general.
- **Referencias pendientes** (`imp_referencias_pendientes`): registro, campo e identificador de OBS de cada dato sin equivalente. Es lo que la conciliación completará en la fase 4 y lo que bloquea la corrección.
- Las **especies frecuentes** se guardan en el lote, sin tabla propia: son una ayuda de carga, no un dato de la marea.
- La semilla queda con los 22 productos y se copia del contrato. Un test compara el esquema con el contrato y dice qué falta.

Probada en bases temporales: desde cero y sobre una copia de la de desarrollo. **Aplicada en la base de desarrollo el 26/12/2026**, después de un respaldo completo (`app/backend/backups/BKP-2026-12-26-DEV-antes-de-obs2027.dump`, verificado restaurándolo) y de eliminar el esquema `import` que había quedado de la prueba del 12/12, con 2 lotes en formato 1. También se cargaron los catálogos: 1.335 especies (las 10 anteriores se conservan), 22 productos y 512 de 513 buques emparejados. La migración no incluye diferencias viejas, ajenas a este módulo, entre `schema.prisma` y las migraciones (claves de `audit` y `datos_api`, y `novedades_email_logs`).

También se corrigió la semilla de especies: emparejaba por nombre vulgar y fundía especies distintas (las cuatro «Centolla» de OBS en una, con el código equivocado). Ahora usa el código INIDEP o el nombre científico. **La importación tiene el mismo defecto** (`ingesta-marea.service.ts`) y se corrige en la fase 4, junto con la conciliación.

**Fase 3 (26/12/2026), en OBS 2027.** Exporta e importa la versión 5 y sigue leyendo de la 2 a la 4. El contrato está en `docs/integracion-sigma/formato-marea-json.md` de ese repositorio. Lo que SIGMA debe respetar:
- `correcciones[]`: `id`, `origen` ("SIGMA"), `momento`, `entidad` (clave del árbol), `accion`, `registroId`, `campo`, `anterior` y `nuevo` (JSON en texto). A lo sumo una fila por registro y campo. El alta no repite los datos; la baja lleva el registro completo.
- `catalogos` incluye las filas que solo nombra una corrección. **Puede traer más de un buque**: el de la marea es el de `marea.buqueId`, no el primero.
- Al reimportar en OBS, las correcciones se reemplazan junto con los datos.

**Fase 4 (26/12/2026).** SIGMA recibe las versiones 2 a 5 de los tres artes.
- **Verificación** (`archivo-marea.ts`): formato, versión, firma, esquema de esa versión y referencias internas, en ese orden y antes de guardar nada. Necesita `OBS2027_CLAVE_FIRMA`; sin ella no se importa. Los esquemas del backend son copias generadas por `scripts/obs-domain.mjs`.
- **Carga** (`volcado-marea.ts`): los campos se toman del archivo y del esquema de Prisma, sin enumerarlos. Un dato sin columna corta la importación en lugar de perderse.
- **Códigos fuera de lista**: un código numérico que no está en su lista no impide recibir la marea, porque es un dato a corregir. La marea real de arrastre trae tres repleciones gástricas «4», que OBS admite al importar del sistema anterior y señala con `BR-SUB-010`. **SIGMA todavía no los señala**: la validación no llama a `validarEjemplar`. Es parte de la fase 6 y no debe consolidarse ninguna marea antes.
- **Conciliación** (`conciliacion-marea.service.ts`): lo elegido se aplica a los registros y se recuerda. Mientras falte algo, no se corrige ni se consolida. Las especies ya no se emparejan por nombre vulgar.
- **Productos propios**: se crean con la marea. En la versión 2, que no los distingue, un producto desconocido se concilia.
- **Reenvíos**: solo se rechaza un archivo repetido si su lote sigue vigente. Confirmar una cabecera distinta exige un motivo.
- Migración `20261226230000_obs2027_correcciones`, con las tablas `correcciones` e `imp_correcciones`.

Probada en una base temporal: las tres mareas reales entran con todos sus datos (22.673, 39.331 y 6.740 valores, contados contra el archivo). La migración se aplicó en la base de desarrollo el 26/12/2026, después de un respaldo (`BKP-2026-12-26-DEV-antes-de-correcciones.dump`).

**Fase 5 (exportación), terminada el 26/12/2026.**

- Un solo exportador (`exportacion-marea.service.ts`, `GET datos-marea/lotes/:loteId/exportar`), durante la corrección y ya consolidada. Sale siempre del área de trabajo, que se conserva al consolidar: por eso no depende de lo que la consolidación todavía no guarda.
- Recorre el árbol de la importación en sentido inverso, con las claves del contrato. Versión 5, `aplicacion.nombre: "SIGMA"`, firmado, con el id de OBS y el año, número y buque de SIGMA.
- `correcciones` sale de **comparar con el archivo original** guardado en `uploads/mareas`, no de sumar el registro de cambios. Si ese archivo falta o cambió, no se exporta: `uploads` tiene que estar en las copias de seguridad (la copia de la base no lo incluye).
- En una segunda corrección se parte de lo que entregó el observador. Si después cambió un dato ya corregido, cuenta su valor.
- Las tallas que SIGMA reescribe se reconocen por muestra y talla, y vuelven con su id: no figuran como baja y alta.
- Cada lote guarda con qué fila de SIGMA se correspondió cada una de OBS (`sigmaId` en `catalogos_originales`), para volver igual aunque las equivalencias generales cambien.
- Lo que OBS no podría importar (datos obligatorios vacíos, repetidos, referencias a algo borrado) se informa al exportar, con el lance. Una especie elegida en SIGMA necesita código INIDEP.
- Verificado con el ejemplo y las tres mareas reales: ida y vuelta idéntica, corregida, segunda vuelta, y con el importador real de OBS 2027 (reemplaza la marea correcta y no duplica catálogos).

**Fase 6 (validación), terminada el 27/12/2026.**

- Las reglas están en `reglas-marea.ts`: recibe la marea en el formato del archivo y no usa la base. El servicio solo arma ese árbol desde las tablas de trabajo, con lo mismo que usa la exportación, y agrega qué advertencias están aceptadas.
- Aplica las reglas `BR-…` y los controles de `consistencia.ts`. Los que en OBS no tienen código propio llevan `BR-GEN-003`, el del informe de consistencia.
- `CM-PAL-001` va en una lista aparte (`propias`, «Controles de SIGMA» en pantalla): no se acepta ni impide consolidar. En la marea real de palangre aparece en 14 de 16 lances, porque OBS admite varias líneas en el agua.
- **Contraste con OBS:** `reglas-marea.spec.ts` compara con lo que informa el código real de OBS 2027 para el ejemplo, 14 variantes suyas con errores sembrados (`fixtures/consistencia-obs2027.json`) y las tres mareas reales (`test-data/obs2027/esperado`, fuera de git).
- **Diferencias conocidas, a propósito:** la producción repetida (`BR-PRO-004`) y la toma fuera del lance (`BR-CAL-012`) son errores, como al guardar en OBS y en su catálogo, aunque su informe las muestre como advertencia. Los avisos de los ejemplares se detallan uno por uno (OBS los resume por muestra) y se suman los que OBS solo muestra en el formulario.
- El control largo-peso se aplica siempre: en OBS se puede desactivar por marea, pero esa elección no viaja en el archivo.
- Una advertencia aceptada vale para ese registro y ese mensaje: si el dato cambia, hay que volver a aceptarla.
- Resultado de las mareas reales: arrastre 15 errores y 96 advertencias; calamar 0 y 1439 (casi todas de ejemplares); palangre 5 y 35.

**Para las fases 7 a 10:** el hallazgo trae el registro y el campo exactos. Hoy «Ir a corregir» abre el lance, la muestra o el día; llegar al ejemplar y al campo depende de los formularios nuevos.

**Fase 7 (motor de corrección), terminada el 27/12/2026.**

- Un solo camino para escribir: `motor-correccion.ts` trabaja sobre la marea en memoria y `operaciones-marea.service.ts` la guarda en una transacción, con el lote bloqueado. Exige tener la marea tomada y conciliada.
- Lo editable sale del contrato del archivo (`campos-editables.ts`), con sus tipos y límites; lo demás se rechaza. Lo que no cambia no se vuelve a revisar, porque puede haber llegado incompleto.
- Cada operación (un formulario, un borrado, una acción masiva) queda en `import.importacion_operaciones` con sus cambios y **se deshace entera**. Si después se tocó lo mismo, pide deshacer primero lo más reciente.
- Los borrados y las acciones masivas se **simulan** antes: se muestra qué se pierde o cuánto cambia, y los conflictos. Lo que está en uso no se borra y se dice dónde.
- Acciones masivas: reemplazar especie, mover fechas, unidad de los descartes (dos modos), recalcular pesos (también regenera las tallas de las muestras por ejemplares), unificar redes o palangres y cambiar un factor.
- El motor ya admite estadíos, contenido gástrico, equipos y lo de calamar; sus **pantallas** llegan en las fases 8 a 10.
- Verificado: pruebas del motor, cada operación contra la base con el ejemplo y las tres mareas reales (hacer, deshacer, marea y archivo idénticos) y los formularios guardando sin cambios en los tres artes.
- La migración `20261227120000_obs2027_operaciones` es nueva. Convierte las correcciones anteriores en operaciones de tipo «previa», que no se deshacen.

**Fase 10 (27/12/2026): calamar. Aprobada.**

- **Lance (`FormLancePotera`):** disposición de OBS 2027, con blocks por clasificación, otro peso de block, otras especies, descarte de producción, profundidades, cálculos, minimapa y validación en vivo.
- **Lista de lances:** por día, con los días sin pesca entre los lances, «Día sin pesca» y «Completar días» (`FormJornada`).
- **Poteras y lámparas (`FormPoteras`):** en Marea y Etapas, en lugar de las redes.
- **Producción (`ProduccionPotera`):** clasificaciones de blocks con su peso, producidos y muestreados, y resumen por lance.
- **Muestras:** muestra biológica con las profundidades del lance y muestreo de block (`FormBlock`).
- **La captura de calamar la calcula el servidor**, como en OBS 2027 (`captura-calamar.ts`): se rehace al cambiar los blocks, el peso de un block, las muestras biológicas, el descarte de producción u otras capturas del lance, y entra en la misma operación, así que deshacer la devuelve a su valor. No se toca en los lances donde nada de eso cambió.
- Se quitaron los formularios genéricos anteriores (`FormLanceModal`, `VentanaOBS`), que ya no usa ningún arte.
- Probado con la marea real de calamar sobre la base temporal: editar y guardar un lance y una clasificación (la captura se recalcula), deshacer, guardar un muestreo de block, abrir día sin pesca, poteras, muestra biológica y alta de lance, móvil del lance, y generar la exportación (sin errores de validación).
- Segunda pasada: altas de lance, día sin pesca («Completar días»), muestra biológica y muestreo de block; guardado de poteras y lámparas; consulta sin tomar la marea y modo oscuro.
- El archivo exportado se importa en OBS 2027, sobre la marea original y en una base vacía, sin avisos; al volver a exportarlo desde OBS no hay ninguna diferencia en la marea (sin contar el historial de la importación).
- Corregido: en consulta, Esc no cerraba los formularios (afectaba a todos los artes), y el botón «Editar poteras y lámparas» no tenía estilo.
- A pedido: botón «Recalcular» en la validación, y el control largo-peso (BR-SUB-012) se guarda por marea (`imp_mareas_datos.control_largo_peso`, migración `20261227130000`). Apagado, la validación no informa esa regla. Se cambia desde la validación o desde los formularios de muestra, queda en el historial y se puede deshacer. No viaja en el archivo de marea.
- El calamar se controla con la curva largo-peso de cada sexo ajustada con la marea ([propuesta](Propuesta%20control%20largo-peso%20calamar.md)), solo en SIGMA. En la marea de prueba, BR-SUB-012 pasó de 748 a 83 advertencias.

**Para las fases 8 a 10:** el formulario de lance todavía muestra en poteras las reglas y la disposición generales (solo se ocultó la sección de arrastre, que agregaba datos vacíos); en poteras la producción no muestra las cajas, aunque las conserva; las fechas del formulario de lance se ven cortadas en pantallas angostas.

**Para la fase 11:** la consolidación todavía admite advertencias sin aceptar, si se confirma, y no guarda en las tablas definitivas lo de calamar, el historial ni las correcciones.

**Fase 11 (27/12/2026): cierre. Para revisión.**

- **Consolidar** exige cero errores y todas las advertencias aceptadas con su motivo. Se pueden aceptar juntas las pendientes de una regla («Aceptar las N»); queda una aceptación por cada una. El servidor comprueba además que quien consolida tenga tomada la marea (antes solo lo impedía la pantalla).
- Las tablas definitivas guardan ahora lo de calamar (lance, arte, lámparas, jornadas sin pesca, categorías de block y datos de muestra y ejemplar), el historial del observador y las correcciones netas, las mismas que salen en el archivo. `consolidacion-marea.spec.ts` falla si el esquema suma un dato que la consolidación no lleve.
- Corregido: reabrir y volver a consolidar una marea con muestras ligadas a un producto (calamar) fallaba.
- **Historial del observador:** pestaña «Acciones e Historial», solo para coordinador y administrador (`GET lotes/:loteId/historial-observador`). El archivo exportado y el original lo incluyen, como exige el formato.
- **Pantallas angostas:** la pestaña de producción se apila y la grilla de captura se desplaza sin encimar el botón.
- **Recorrido de las tres mareas de prueba** sobre una copia temporal: errores resueltos, advertencias aceptadas, consolidar, reabrir, volver a consolidar, exportar, informe Word y recibo de otolitos. La tabla `Marea` solo cambia el estado y su fecha de actualización. En arrastre y palangre los errores se resolvieron borrando los registros observados: el ensayo no evalúa cómo corregirlos.
- **Criterios 1, 2, 3 y 5:** cubiertos por los tests automáticos de `datos-marea`. Criterio 6: un segundo usuario no puede aceptar advertencias ni consolidar.
- **Ensayo de la migración:** sobre la copia de desarrollo anterior a los cambios, las seis migraciones se aplican y `mareas`, etapas y movimientos quedan idénticos. Sobre la copia de producción del 15/12 (solo el esquema `public`; base temporal, ya borrada) las seis migraciones se aplican; las 39 tablas que conservan sus columnas quedan idénticas y las 6 cuyas columnas cambian (lances, capturas, producciones, muestras, tallas y submuestras) estaban vacías. La carga de catálogos solo modifica `especies` (de 10 a 1.335). El desvío de esquema es el mismo que en desarrollo (`novedades_email_logs`). No cubre los esquemas `audit` (sus disparadores no se crearon en la copia) ni `datos_api`, ni puede decir si en el servidor existe `import`.

**Para el despliegue**

1. Copia de seguridad.
2. Las migraciones se aplican al arrancar. Si la base tuviera un esquema `import` previo, la primera falla: comprobar antes que no exista.
3. Cargar los catálogos: `ts-node prisma/seed-obs2027-catalogos.ts` (en el ensayo creó 1.325 especies y actualizó 8).
4. Configurar `OBS2027_CLAVE_FIRMA`.

## 5. Dependencias

```
0 → 1 → 2 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11
        3 ──────┘
```

La fase 3 (en OBS 2027) puede hacerse en paralelo con la 2 y la 4, pero debe estar lista para cerrar la 5.

## 6. Riesgos

| Riesgo | Cómo se controla |
|---|---|
| El backend de SIGMA aplica las migraciones solo, al arrancar, y la primera elimina columnas de las tablas de lances, capturas y muestras | Antes de fusionar en `develop`, comprobar en producción que esas tablas están vacías, y hacer una copia de seguridad |
| OBS 2027 sigue cambiando mientras se hace esto | Los tests de contrato y de deriva avisan; la actualización es ejecutar el script |
| Observadores con una versión vieja de OBS | Publicar la versión nueva antes de devolver mareas |
| Datos personales en los archivos reales | Carpeta ignorada por git; nunca se suben |

## 7. Detalles propuestos, a confirmar con el plan

No se consultaron por separado. Si no está de acuerdo con alguno, se cambia antes de empezar.

1. `correcciones` lleva el **resultado neto** por campo (valor del observador → valor final), no cada paso intermedio.
2. SIGMA exporta **siempre en versión 5**, aunque la marea haya entrado en la 4.
3. OBS 2027 guarda y conserva las correcciones, pero **no las muestra** en pantalla.
4. Mientras haya catálogos sin conciliar, la marea se puede **ver pero no corregir**.
5. Puede exportar quien tiene tomada la marea, además de coordinadores y administradores.
6. El lance de arrastre sigue tomando de la red elegida sus medidas y mallas. Es parte del dato, no una ayuda de carga.
7. Un cambio de estructura en las tablas de `public` no modifica los datos de `Marea`: al importar solo cambia su estado.

**Fase 8, primer tramo (27/12/2026): base común y lance de arrastre. Aprobado.**

- Base común en `modules/datos-marea/obs-ui/`, portada de OBS 2027 con los colores del tema de SIGMA y los estilos acotados a `.obs-ui`: campo con unidad, cuentas y calculadora, catálogo, fecha, hora, coordenada, opciones, panel de validación, ventana, avisos y confirmaciones, y `useFormulario` (foco, Enter, errores en el campo, advertencias, alta continua y aviso de descarte).
- Lance de arrastre (`FormLanceArrastre.vue`): disposición de OBS, grilla de captura, cálculos, minimapa y validación en vivo. Palangre y poteras siguen con el formulario anterior.
- «Ir a corregir» abre el lance de arrastre y enfoca el campo del hallazgo.
- La consulta sin tomar la marea muestra el formulario bloqueado (no se probó en pantalla).
- Probado sobre una base temporal con las mareas de prueba: editar, alta con alta continua, salto desde un hallazgo, descarte, claro, oscuro y móvil (en móvil la grilla de captura se desplaza en horizontal).
- No se incluye: ventana de escala Beaufort, presión en mmHg, altas de red sin salir del formulario, croquis, cubicador ni voz.

**Fase 8, segundo tramo (27/12/2026): marea, etapa, red, muestra y submuestra. Aprobado.**

- Formularios `FormMarea`, `FormEtapa`, `FormRed`, `FormMuestra` (con estadíos y muestra armada por ejemplares) y `FormSubmuestra` (con contenido gástrico), con la disposición de OBS 2027. Reemplazan a los modales anteriores de muestra y submuestra, que se quitaron.
- «Ir a corregir» abre la marea, la etapa, la red, la muestra o el ejemplar señalado y enfoca el campo.
- El detalle del lote incluye los grupos de contenido gástrico.
- Corregido en el lance de arrastre: el arte se comparaba con la clave de OBS 2027 sin convertirla, y en tangones se ocultaba y se borraba «Nº de redes».
- Probado sobre la base temporal: abrir los cinco formularios, guardar una muestra con su submuestra y contenido, salto hasta el ejemplar, «Nº de redes» con tangones, y la muestra en claro, oscuro y móvil (las grillas se desplazan en horizontal).
- Sin probar en pantalla: guardar marea, etapa y red; altas; la consulta sin tomar la marea; el oscuro y el móvil de los demás formularios.

**Muestra de calamar en arrastre (27/12/2026). Aprobado.**

- `FormMuestraCalamar`: la muestra biológica de OBS 2027, con los datos de la toma y un renglón por ejemplar, validado al salir de él.
- Se abre al editar una muestra de calamar de captura, en milímetros y armada con ejemplares; con el botón «Muestra de calamar»; al elegir calamar en un alta; y desde la validación, en el ejemplar señalado. El contenido gástrico se carga en la submuestra.
- No se incluyen la lectura en voz alta ni el borrador ante cortes de luz. Las profundidades y la elección del tipo de muestra, propias de poteras, quedan para la fase 10. Ejemplares por kg y edad no se editan: el formulario de OBS tampoco los pide.
- Probado sobre la base temporal: editar y guardar (con el contenido gástrico conservado), Esc en una celda, alta, paso a otra especie y vuelta, y modo oscuro. Sin probar en pantalla: móvil, consulta sin tomar la marea y salto desde un hallazgo.

**Explicación de las reglas en la validación (27/12/2026).**

- Cada código `BR-…` de la pestaña Validación muestra la regla al pasar el mouse y, al hacer clic, un diálogo con la regla, su fuente y el caso puntual.
- Los textos se generan del catálogo de OBS 2027 con `node scripts/catalogo-reglas.mjs --desde <repo>`, que quita las referencias internas. No se incluyen las reglas de control interno.

**Mensajes de validación con el dato encontrado (27/12/2026).** Las reglas de OBS 2027 (commits `79501c2` y `fbe4851`) dicen el valor cargado y las cifras que comparan. Las aceptaciones de advertencias cuyo mensaje cambió hay que volver a hacerlas.

**Fase 8, tercer tramo (27/12/2026): buque y producción. Aprobado.**

- **Buque e informe:** ficha del buque, instrumental, pozos, cajones y bitácora con alta, edición y baja, con los formularios de OBS. «Ir a corregir» abre el formulario que corresponde.
- **Producción:** registro, especie y producto, langostino por día y merluza negra por día portados de OBS. `TabProduccionControl` pasó de unas 1.100 líneas a unas 230; el balance, las combinaciones y el resumen de merluza negra quedan en `components/produccion/`. «Ir a corregir» abre el registro o la combinación observada.
- **No se editan en SIGMA:** el croquis y el dibujo de los pozos, ni el factor de captura; BR-CUB-001 solo se puede aceptar o corregir en OBS 2027. Los productos propios no se agregan desde SIGMA: se elige uno del catálogo.
- **Pendiente para la fase 11:** en pantallas angostas la pestaña de producción no se apila (ya ocurría antes de dividirla).

**Fase 8 aprobada (27/12/2026).**

**Fase 9 (27/12/2026): palangre. Aprobada.**

- **Palangre de la marea:** formulario de OBS 2027 (`obs/FormPalangre.vue`), con aviso de cuántos lances lo usan. Reemplaza al diálogo anterior, que solo tenía nombre, tramo y anzuelos.
- **Lance de palangre:** `obs/FormLancePalangre.vue`, con filado, virado, tiempo y mar, aparejo, captura con piezas, cálculos, minimapa y validación en vivo. Se puede cargar un palangre nuevo sin salir del lance (Ins), y «Ir a corregir» abre el lance en el campo.
- **Producción por bolsas y muestras:** se usan los formularios de la fase 8. Se corrigió la fecha del virado, que en el selector de lance de las muestras se veía sin formato.
- **Diferencias con OBS 2027**, las mismas que en arrastre: la presión se muestra en hPa (la unidad cargada se conserva) y no hay ventana con la escala de Beaufort.
- **Probado con la marea real de palangre:** lance (ver, guardar, alta), palangre (ver y alta desde el lance), «Ir a corregir», bolsas del día y muestra. Al guardar un lance solo cambia lo editado.
- **Pendiente para la fase 11:** en pantallas angostas, el pie de la grilla de captura encima el botón «Agregar especie» con el total.

## Posiciones contra el recorrido del buque (27/12/2026)

Control propio de SIGMA (`validacion-track.ts`), portado de ControlMareas, que lo hacía con el archivo «T». SIGMA usa el recorrido que ya guarda (`datos_api.buque_trayectoria_puntos`). Va en «Controles de SIGMA»: no se acepta ni impide consolidar.

- `CM-TRK-001`: por cada inicio y fin de lance se toman los puntos de hasta 2 horas antes o después; si navegando a 11 nudos desde el que mejor la explica faltan más de 10 millas, se advierte.
- `CM-TRK-002` (nuevo respecto de la app anterior): avisa que una posición no se controló. Si no hay ningún punto para la marea, sale un solo aviso.
- La hora del lance se toma como hora argentina (UTC−3).
- En calamar solo se controla el inicio: el fin del lance no se guarda.
- Probado con un recorrido inventado sobre una copia de la base; falta contrastarlo con una marea que tenga recorrido real.

### Recorrido sobre el mapa de lances (28/12/2026)

En «Lances y Capturas», el lance elegido muestra el recorrido del buque desde 1, 3 (por defecto), 6, 12 o 24 horas antes de su inicio hasta las mismas horas después de su fin (`TrackLance.vue`, `lib/track.ts`). Al tocar un extremo en el mapa, el buque se ubica en el punto más cercano a esa hora y una tarjeta muestra fecha, hora, posición, rumbo y velocidad reales, con la diferencia respecto de lo declarado. En palangre se suman el fin del filado y el inicio del virado. Usa `GET /tracking/history/:buqueId`. Probado en una marea de arrastre con un recorrido inventado; falta probarlo con recorrido real y en palangre.

