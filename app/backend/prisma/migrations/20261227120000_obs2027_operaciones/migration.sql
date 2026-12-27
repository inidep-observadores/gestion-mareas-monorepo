-- Las correcciones se agrupan por operación, para deshacerlas enteras.

-- CreateTable
CREATE TABLE "import"."importacion_operaciones" (
    "id" UUID NOT NULL,
    "lote_id" UUID NOT NULL,
    "usuario_id" UUID,
    "fecha_hora" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "motivo" TEXT,
    "deshecha_en" TIMESTAMPTZ(6),
    "deshecha_por_id" UUID,

    CONSTRAINT "importacion_operaciones_pkey" PRIMARY KEY ("id")
);

-- Lo corregido antes de agruparlo queda en el historial, pero no se puede deshacer: no guardaba todos los datos
INSERT INTO "import"."importacion_operaciones" ("id", "lote_id", "usuario_id", "fecha_hora", "tipo", "descripcion", "motivo")
SELECT COALESCE("lote_accion_id", "id"), "lote_id", (ARRAY_AGG("usuario_id"))[1], MIN("fecha_hora"), 'previa', 'Corrección anterior', MIN("motivo")
FROM "import"."importacion_cambios"
GROUP BY COALESCE("lote_accion_id", "id"), "lote_id";

-- AlterTable
ALTER TABLE "import"."importacion_cambios" ADD COLUMN "accion" TEXT,
ADD COLUMN "operacion_id" UUID,
ALTER COLUMN "campo" DROP NOT NULL;

UPDATE "import"."importacion_cambios" SET "operacion_id" = COALESCE("lote_accion_id", "id"), "accion" = 'modificacion';

-- DropForeignKey
ALTER TABLE "import"."importacion_cambios" DROP CONSTRAINT "importacion_cambios_lote_id_fkey";
ALTER TABLE "import"."importacion_cambios" DROP CONSTRAINT "importacion_cambios_usuario_id_fkey";

-- DropIndex
DROP INDEX "import"."importacion_cambios_lote_id_fecha_hora_idx";
DROP INDEX "import"."importacion_cambios_lote_id_tabla_registro_id_idx";

-- AlterTable
ALTER TABLE "import"."importacion_cambios" ALTER COLUMN "accion" SET NOT NULL,
ALTER COLUMN "operacion_id" SET NOT NULL,
DROP COLUMN "es_accion_masiva",
DROP COLUMN "fecha_hora",
DROP COLUMN "lote_accion_id",
DROP COLUMN "lote_id",
DROP COLUMN "motivo",
DROP COLUMN "usuario_id";

-- CreateIndex
CREATE INDEX "importacion_operaciones_lote_id_fecha_hora_idx" ON "import"."importacion_operaciones"("lote_id", "fecha_hora");
CREATE INDEX "importacion_cambios_operacion_id_idx" ON "import"."importacion_cambios"("operacion_id");

-- AddForeignKey
ALTER TABLE "import"."importacion_operaciones" ADD CONSTRAINT "importacion_operaciones_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "import"."importacion_operaciones" ADD CONSTRAINT "importacion_operaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "import"."importacion_operaciones" ADD CONSTRAINT "importacion_operaciones_deshecha_por_id_fkey" FOREIGN KEY ("deshecha_por_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "import"."importacion_cambios" ADD CONSTRAINT "importacion_cambios_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "import"."importacion_operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
