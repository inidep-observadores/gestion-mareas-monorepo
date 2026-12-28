
-- CreateTable
CREATE TABLE "respuestas_informe" (
    "marea_id" UUID NOT NULL,
    "registro_aves_mamiferos" TEXT,
    "aleteo" TEXT,
    "habitabilidad" TEXT,
    "actualizado_por_id" UUID,
    "fecha_actualizacion" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "respuestas_informe_pkey" PRIMARY KEY ("marea_id")
);

-- AddForeignKey
ALTER TABLE "respuestas_informe" ADD CONSTRAINT "respuestas_informe_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

