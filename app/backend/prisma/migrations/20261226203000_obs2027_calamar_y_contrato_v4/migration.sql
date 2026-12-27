-- Completa la integración con OBS 2027 (contrato versión 4): calamar, historial del observador,
-- productos propios de una marea y referencias a catálogos sin conciliar.

-- DropForeignKey
ALTER TABLE "mareas_productos" DROP CONSTRAINT "mareas_productos_producto_id_fkey";

-- DropIndex
DROP INDEX "mareas_productos_marea_id_especie_id_producto_id_key";

-- DropIndex
DROP INDEX "productos_pesqueros_codigo_key";

-- AlterTable
ALTER TABLE "import"."imp_mareas_productos" ADD COLUMN     "categorias" TEXT,
ADD COLUMN     "en_desuso" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "import"."imp_muestras" ADD COLUMN     "fecha_toma" DATE,
ADD COLUMN     "hora_toma" INTEGER,
ADD COLUMN     "sin_medidas_sexuales" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "import"."imp_submuestras" ADD COLUMN     "hectocotilo_sin_ventosas_mm" INTEGER,
ADD COLUMN     "hectocotilo_total_mm" INTEGER,
ADD COLUMN     "nidamental_mm" INTEGER;

-- AlterTable
ALTER TABLE "import"."lotes_importacion" ADD COLUMN     "especies_frecuentes" JSONB,
ADD COLUMN     "obs_marea_id" UUID;

-- AlterTable
ALTER TABLE "mareas_productos" ADD COLUMN     "categorias" TEXT,
ADD COLUMN     "en_desuso" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "muestras" ADD COLUMN     "fecha_toma" DATE,
ADD COLUMN     "hora_toma" INTEGER,
ADD COLUMN     "sin_medidas_sexuales" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "productos_pesqueros" ADD COLUMN     "marea_id" UUID,
ADD COLUMN     "propio" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "submuestras" ADD COLUMN     "hectocotilo_sin_ventosas_mm" INTEGER,
ADD COLUMN     "hectocotilo_total_mm" INTEGER,
ADD COLUMN     "nidamental_mm" INTEGER;

-- CreateTable
CREATE TABLE "lances_potera" (
    "lance_id" UUID NOT NULL,
    "numero_lineas" INTEGER,
    "minutos_pesca" INTEGER,
    "profundidad_linea_x10" INTEGER,

    CONSTRAINT "lances_potera_pkey" PRIMARY KEY ("lance_id")
);

-- CreateTable
CREATE TABLE "artes_poteras" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "maquinas_simples" INTEGER,
    "maquinas_dobles" INTEGER,
    "poteras_por_linea" INTEGER,
    "distancia_poteras_mx100" INTEGER,

    CONSTRAINT "artes_poteras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lamparas_potera" (
    "id" UUID NOT NULL,
    "arte_poteras_id" UUID NOT NULL,
    "ubicacion" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "cantidad" INTEGER,
    "color" TEXT,
    "potencia_kw_x100" INTEGER,

    CONSTRAINT "lamparas_potera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jornadas_sin_pesca" (
    "id" UUID NOT NULL,
    "etapa_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "nota" TEXT NOT NULL,
    "grados_lat" INTEGER,
    "minutos_lat_x100" INTEGER,
    "grados_lon" INTEGER,
    "minutos_lon_x100" INTEGER,
    "temperatura_superficie_x10" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "jornadas_sin_pesca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_block" (
    "id" UUID NOT NULL,
    "marea_producto_id" UUID NOT NULL,
    "categoria" TEXT NOT NULL,
    "peso_block_g" INTEGER NOT NULL,

    CONSTRAINT "categorias_block_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cambios_datos" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "momento" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "registro_id" UUID,
    "nro_lance" INTEGER,
    "fecha_dato" DATE,
    "especie_id" UUID,
    "anterior" INTEGER,
    "nuevo" INTEGER,
    "diferencia_antes_g" INTEGER,
    "diferencia_despues_g" INTEGER,
    "produccion_cargada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "cambios_datos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."imp_lances_potera" (
    "lote_id" UUID NOT NULL,
    "lance_id" UUID NOT NULL,
    "numero_lineas" INTEGER,
    "minutos_pesca" INTEGER,
    "profundidad_linea_x10" INTEGER,

    CONSTRAINT "imp_lances_potera_pkey" PRIMARY KEY ("lote_id","lance_id")
);

-- CreateTable
CREATE TABLE "import"."imp_artes_poteras" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "maquinas_simples" INTEGER,
    "maquinas_dobles" INTEGER,
    "poteras_por_linea" INTEGER,
    "distancia_poteras_mx100" INTEGER,

    CONSTRAINT "imp_artes_poteras_pkey" PRIMARY KEY ("lote_id")
);

-- CreateTable
CREATE TABLE "import"."imp_lamparas_potera" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "ubicacion" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "cantidad" INTEGER,
    "color" TEXT,
    "potencia_kw_x100" INTEGER,

    CONSTRAINT "imp_lamparas_potera_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_jornadas_sin_pesca" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "etapa_id" UUID NOT NULL,
    "fecha" DATE,
    "nota" TEXT NOT NULL,
    "grados_lat" INTEGER,
    "minutos_lat_x100" INTEGER,
    "grados_lon" INTEGER,
    "minutos_lon_x100" INTEGER,
    "temperatura_superficie_x10" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_jornadas_sin_pesca_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_categorias_block" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "marea_producto_id" UUID NOT NULL,
    "categoria" TEXT NOT NULL,
    "peso_block_g" INTEGER NOT NULL,

    CONSTRAINT "imp_categorias_block_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_cambios_datos" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "momento" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "registro_id" UUID,
    "nro_lance" INTEGER,
    "fecha_dato" DATE,
    "especie_id" UUID,
    "anterior" INTEGER,
    "nuevo" INTEGER,
    "diferencia_antes_g" INTEGER,
    "diferencia_despues_g" INTEGER,
    "produccion_cargada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "imp_cambios_datos_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_referencias_pendientes" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "tabla" TEXT NOT NULL,
    "registro_id" UUID NOT NULL,
    "campo" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "obs_uuid" UUID NOT NULL,

    CONSTRAINT "imp_referencias_pendientes_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "artes_poteras_marea_id_key" ON "artes_poteras"("marea_id");

-- CreateIndex
CREATE UNIQUE INDEX "lamparas_potera_arte_poteras_id_ubicacion_orden_key" ON "lamparas_potera"("arte_poteras_id", "ubicacion", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "jornadas_sin_pesca_etapa_id_fecha_key" ON "jornadas_sin_pesca"("etapa_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_block_marea_producto_id_categoria_key" ON "categorias_block"("marea_producto_id", "categoria");

-- CreateIndex
CREATE INDEX "cambios_datos_marea_id_idx" ON "cambios_datos"("marea_id");

-- CreateIndex
CREATE INDEX "imp_jornadas_sin_pesca_lote_id_etapa_id_idx" ON "import"."imp_jornadas_sin_pesca"("lote_id", "etapa_id");

-- CreateIndex
CREATE INDEX "imp_categorias_block_lote_id_marea_producto_id_idx" ON "import"."imp_categorias_block"("lote_id", "marea_producto_id");

-- CreateIndex
CREATE INDEX "imp_referencias_pendientes_lote_id_entidad_obs_uuid_idx" ON "import"."imp_referencias_pendientes"("lote_id", "entidad", "obs_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "imp_referencias_pendientes_lote_id_tabla_registro_id_campo_key" ON "import"."imp_referencias_pendientes"("lote_id", "tabla", "registro_id", "campo");

-- CreateIndex
CREATE UNIQUE INDEX "mareas_productos_marea_id_especie_id_producto_id_factor_con_key" ON "mareas_productos"("marea_id", "especie_id", "producto_id", "factor_conversion_x100");

-- CreateIndex (NULLS NOT DISTINCT a mano: sin marea, el código tampoco se repite en el catálogo general)
CREATE UNIQUE INDEX "productos_pesqueros_codigo_marea_id_key" ON "productos_pesqueros"("codigo", "marea_id") NULLS NOT DISTINCT;

-- AddForeignKey
ALTER TABLE "productos_pesqueros" ADD CONSTRAINT "productos_pesqueros_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_productos" ADD CONSTRAINT "mareas_productos_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos_pesqueros"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances_potera" ADD CONSTRAINT "lances_potera_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artes_poteras" ADD CONSTRAINT "artes_poteras_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lamparas_potera" ADD CONSTRAINT "lamparas_potera_arte_poteras_id_fkey" FOREIGN KEY ("arte_poteras_id") REFERENCES "artes_poteras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jornadas_sin_pesca" ADD CONSTRAINT "jornadas_sin_pesca_etapa_id_fkey" FOREIGN KEY ("etapa_id") REFERENCES "etapas_observadas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categorias_block" ADD CONSTRAINT "categorias_block_marea_producto_id_fkey" FOREIGN KEY ("marea_producto_id") REFERENCES "mareas_productos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cambios_datos" ADD CONSTRAINT "cambios_datos_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_lances_potera" ADD CONSTRAINT "imp_lances_potera_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_artes_poteras" ADD CONSTRAINT "imp_artes_poteras_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_lamparas_potera" ADD CONSTRAINT "imp_lamparas_potera_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_jornadas_sin_pesca" ADD CONSTRAINT "imp_jornadas_sin_pesca_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_categorias_block" ADD CONSTRAINT "imp_categorias_block_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_cambios_datos" ADD CONSTRAINT "imp_cambios_datos_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_referencias_pendientes" ADD CONSTRAINT "imp_referencias_pendientes_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
