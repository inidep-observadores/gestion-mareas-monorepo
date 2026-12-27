-- La relación largo-peso del gatuzo (Mustelus schmitti, 7106020201) se había cargado en el escalandrún (7105010101).
-- En una base sin catálogos no hace nada: la semilla ya la trae corregida.
UPDATE "public"."relaciones_largo_peso" SET "codigo_especie" = '7106020201'
WHERE "codigo_especie" = '7105010101' AND "sexo" = 0 AND "tipo_medida" = 'LT' AND "param_a" = '0.002' AND "param_b" = '3.1913'
  AND EXISTS (SELECT 1 FROM "public"."especies" WHERE "codigo_inidep" = '7106020201')
  AND NOT EXISTS (SELECT 1 FROM "public"."relaciones_largo_peso" WHERE "codigo_especie" = '7106020201' AND "sexo" = 0 AND "tipo_medida" = 'LT');
