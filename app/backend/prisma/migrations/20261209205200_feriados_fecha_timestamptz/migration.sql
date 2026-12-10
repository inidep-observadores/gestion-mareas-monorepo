-- Convertir la columna fecha de la tabla feriados de DATE a TIMESTAMPTZ(6)
-- Se asume zona horaria de Buenos Aires (-3) para que la fecha local quede en 00:00:00-03:00

ALTER TABLE "feriados"
  ALTER COLUMN "fecha" TYPE TIMESTAMPTZ(6)
  USING ("fecha"::TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires');
