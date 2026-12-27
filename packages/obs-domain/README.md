# Reglas y cálculos de OBS 2027

Fuente única en SIGMA de las reglas `BR-…` y los cálculos de OBS 2027. **No se edita nada a mano**: ni acá ni en las copias.

| Contenido | Qué es |
|---|---|
| `src/`, `test/` | `packages/domain` de OBS 2027, sin cambios |
| `contrato/` | Contrato del archivo de marea: esquemas, marea ficticia de ejemplo, modelo de datos sugerido y catálogos (los catálogos se copian a la semilla del backend, y los esquemas, a `datos-marea/schemas`) |
| `origen.json` | Versión y commit de OBS 2027, y la suma de cada archivo |

El backend y el frontend usan copias generadas (`app/backend/src/obs-domain` y `app/frontend/src/modules/datos-marea/domain`) porque cada uno se construye en Docker viendo solo su carpeta.

## Actualizar

```powershell
node scripts/obs-domain.mjs --desde D:\ruta\a\OBS2026
```

Toma lo confirmado en `HEAD` (o en `--ref v0.43.0`), nunca cambios sin confirmar. Después, ejecutar los tests del backend y del frontend; los del frontend incluyen los de `test/`.

## Si un test dice que las reglas no coinciden

- Se editó una copia o el paquete: llevar el cambio a OBS 2027, o descartarlo con `node scripts/obs-domain.mjs`.
- Lo que sea propio de SIGMA (textos, presentación, adaptadores) va fuera de estas carpetas.
