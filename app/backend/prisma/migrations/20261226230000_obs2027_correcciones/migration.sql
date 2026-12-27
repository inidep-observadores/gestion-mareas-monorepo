-- Correcciones de SIGMA que trae el archivo de una marea ya devuelta (contrato versión 5 de OBS 2027).

-- CreateTable
CREATE TABLE "correcciones" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "origen" TEXT NOT NULL,
    "momento" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "registro_id" UUID NOT NULL,
    "campo" TEXT,
    "anterior" TEXT,
    "nuevo" TEXT,

    CONSTRAINT "correcciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."imp_correcciones" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "origen" TEXT NOT NULL,
    "momento" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "registro_id" UUID NOT NULL,
    "campo" TEXT,
    "anterior" TEXT,
    "nuevo" TEXT,

    CONSTRAINT "imp_correcciones_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateIndex
CREATE INDEX "correcciones_marea_id_idx" ON "correcciones"("marea_id");

-- AddForeignKey
ALTER TABLE "correcciones" ADD CONSTRAINT "correcciones_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_correcciones" ADD CONSTRAINT "imp_correcciones_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
