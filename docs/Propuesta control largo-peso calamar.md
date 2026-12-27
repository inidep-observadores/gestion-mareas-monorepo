# Propuesta: control largo-peso del calamar con la curva de cada marea

**Estado: aprobada y programada en SIGMA (27/12/2026)**, con mínimo 100, curva fija y sin cambiar OBS 2027. La curva se ajusta al importar la marea; en las ya importadas, con «Ajustar a la marea». Código: `curva-largo-peso.ts`; columna `imp_mareas_datos.curvas_largo_peso` (migración `20261227140000`).

## Problema

BR-SUB-012 avisa cuando el peso de un ejemplar se aparta más de ±30 % del que da la relación largo-peso del catálogo. Para *Illex argentinus* el catálogo tiene una sola curva (a = 0,011, b = 3,15, ambos sexos). En la marea 2026-033 marca 748 de 3.904 ejemplares (19,2 %), 723 de ellos por pesar más de lo esperado: el 31,1 % de los machos y el 3,4 % de las hembras.

## Regla propuesta

1. **Alcance:** *Illex argentinus*, machos y hembras, cada sexo por separado. Los indeterminados y las demás especies siguen con el catálogo.
2. **Ajuste:** `ln P = ln a + b · ln LM` con los ejemplares de la marea. Se ajusta, se apartan los que difieren más de ±30 % y se vuelve a ajustar una vez, para que los errores de carga no muevan la curva.
3. **Mínimo:** 100 ejemplares del sexo. Con menos, o si b queda fuera de 2 a 4, se usa el catálogo.
4. **Margen:** ±30 %, como hoy.
5. **Curva fija:** se calcula una vez, se guarda en la marea y solo cambia con «Volver a ajustar». Queda en el historial y se puede deshacer.
6. **Mensaje:** «Ejemplar 5: el peso (… g) no condice con el largo; por la curva de los machos de esta marea serían unos … g».
7. **A la vista**, en la validación, para cada sexo: origen de la curva (marea o catálogo), a, b, ejemplares usados y apartados, y cuánto difiere del catálogo. Es informativo, no una advertencia.
8. La casilla «Controlar largo-peso» sigue igual: apagada, no se informa la regla.

**Por qué la curva queda fija:** una advertencia aceptada se reconoce, entre otras cosas, por su mensaje, que incluye el peso esperado. Si la curva se recalculara con cada corrección, las ya aceptadas volverían a aparecer.

## Comprobación con la marea 2026-033

| | Catálogo | Curva de la marea |
|---|---|---|
| Machos (2.219) | 31,1 % marcados | 1,5 % (b = 2,95) |
| Hembras (1.685) | 3,4 % | 3,0 % (b = 2,72) |
| Total | 748 | 83 |

- **Errores de carga:** con un 3 % de pesos multiplicados por diez, el ajuste simple se corre entre 6 % y 9 %; apartando los atípicos, 1 %.
- **Mínimo de 100:** en 300 sorteos de 100 ejemplares, en el 95 % de los casos las marcas de más respecto de la curva con todos los datos no superan el 1,2 % en machos y el 0,7 % en hembras. El b de las hembras todavía varía bastante (2,39 a 3,09 entre los percentiles 5 y 95).

## Límites

- Es **una sola marea**. Los umbrales (100 ejemplares, 2 a 4) conviene revisarlos con más.
- Un error parejo de la balanza o de la regla queda incorporado a la curva. Para eso está la diferencia contra el catálogo, que alguien tiene que mirar.
- La curva de una marea mezcla estadios de madurez, zonas y fechas.

## Alternativa sin programar

El sistema ya prefiere una curva por sexo cuando el catálogo la tiene. Cargar en el catálogo parámetros de machos y hembras avalados por quienes estudian la especie reduciría las marcas sin cambiar la regla. No conviene sacarlos de una sola marea.

## Aplicación

Primero en SIGMA. En OBS 2027 la curva propia no existe hasta juntar 100 ejemplares a bordo, así que allí habría que decidirlo aparte; mientras tanto, OBS marcará más advertencias que SIGMA para la misma marea.

## Decidido

Mínimo de 100 ejemplares por sexo, curva fija y solo en SIGMA.
