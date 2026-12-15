-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "import";

-- CreateEnum
CREATE TYPE "import"."LoteEstado" AS ENUM ('RECIBIDO', 'EN_CORRECCION', 'DELEGADO', 'CONSOLIDADO', 'REEMPLAZADO', 'DESESTIMADO');

-- DropForeignKey
ALTER TABLE "lances" DROP CONSTRAINT "lances_cod_arte_pesca_fkey";

-- DropForeignKey
ALTER TABLE "lances" DROP CONSTRAINT "lances_etapa_id_fkey";

-- DropForeignKey
ALTER TABLE "capturas" DROP CONSTRAINT "capturas_lance_id_fkey";

-- DropForeignKey
ALTER TABLE "muestras" DROP CONSTRAINT "muestras_lance_id_fkey";

-- DropForeignKey
ALTER TABLE "muestras_detalle_talla" DROP CONSTRAINT "muestras_detalle_talla_muestra_id_fkey";

-- DropForeignKey
ALTER TABLE "submuestras" DROP CONSTRAINT "submuestras_muestra_id_fkey";

-- DropForeignKey
ALTER TABLE "producciones" DROP CONSTRAINT "producciones_especie_id_fkey";

-- DropForeignKey
ALTER TABLE "producciones" DROP CONSTRAINT "producciones_marea_id_fkey";

-- DropIndex
DROP INDEX "lances_etapa_id_idx";

-- DropIndex
DROP INDEX "lances_etapa_id_numero_lance_key";

-- DropIndex
DROP INDEX "capturas_lance_id_idx";

-- DropIndex
DROP INDEX "muestras_lance_id_idx";

-- DropIndex
DROP INDEX "muestras_lance_id_especie_id_tipo_muestra_key";

-- DropIndex
DROP INDEX "muestras_detalle_talla_muestra_id_idx";

-- DropIndex
DROP INDEX "muestras_detalle_talla_muestra_id_talla_mm_key";

-- DropIndex
DROP INDEX "submuestras_muestra_id_idx";

-- DropIndex
DROP INDEX "submuestras_muestra_id_numero_ejemplar_key";

-- DropIndex
DROP INDEX "producciones_marea_id_idx";

-- DropIndex
DROP INDEX "producciones_marea_id_especie_id_fecha_producto_categoria_key";

-- AlterTable
ALTER TABLE "especies" ADD COLUMN     "codigo_inidep" TEXT;

-- AlterTable
ALTER TABLE "lances" DROP COLUMN "area_barrida",
DROP COLUMN "calador",
DROP COLUMN "captura_total_kg",
DROP COLUMN "cod_arte_pesca",
DROP COLUMN "descarte_total_kg",
DROP COLUMN "distancia_red",
DROP COLUMN "estacion_gral",
DROP COLUMN "fondo_max",
DROP COLUMN "fondo_min",
DROP COLUMN "fuente_dato",
DROP COLUMN "hora_final",
DROP COLUMN "hora_inicio",
DROP COLUMN "lat_final",
DROP COLUMN "lat_inicio",
DROP COLUMN "long_final",
DROP COLUMN "long_inicio",
DROP COLUMN "mus",
DROP COLUMN "numero_lance",
DROP COLUMN "observaciones_lance",
DROP COLUMN "prof_final",
DROP COLUMN "prof_inicio",
DROP COLUMN "rumbo",
DROP COLUMN "tamiz",
DROP COLUMN "tiempo_red",
DROP COLUMN "tipo_arte_pesca",
DROP COLUMN "velocidad_arrastre",
ADD COLUMN     "arte_id" UUID NOT NULL,
ADD COLUMN     "captura_total_g" INTEGER,
ADD COLUMN     "comentarios" TEXT,
ADD COLUMN     "descarte_total_g" INTEGER,
ADD COLUMN     "estado_mar_codigo" INTEGER,
ADD COLUMN     "estado_tiempo_codigo" INTEGER,
ADD COLUMN     "fecha_fin" DATE,
ADD COLUMN     "grados_lat_fin" INTEGER,
ADD COLUMN     "grados_lat_ini" INTEGER,
ADD COLUMN     "grados_lon_fin" INTEGER,
ADD COLUMN     "grados_lon_ini" INTEGER,
ADD COLUMN     "hora_fin" INTEGER,
ADD COLUMN     "hora_ini" INTEGER,
ADD COLUMN     "minutos_lat_fin_x100" INTEGER,
ADD COLUMN     "minutos_lat_ini_x100" INTEGER,
ADD COLUMN     "minutos_lon_fin_x100" INTEGER,
ADD COLUMN     "minutos_lon_ini_x100" INTEGER,
ADD COLUMN     "nro_lance" INTEGER NOT NULL,
ADD COLUMN     "presenciado" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "presion_x10" INTEGER,
ADD COLUMN     "profundidad_fin_x10" INTEGER,
ADD COLUMN     "profundidad_ini_x10" INTEGER,
ADD COLUMN     "rumbo_grados" INTEGER,
ADD COLUMN     "temperatura_aire_x10" INTEGER,
ADD COLUMN     "temperatura_fondo_x10" INTEGER,
ADD COLUMN     "temperatura_superficie_x10" INTEGER,
ADD COLUMN     "unidad_presion" TEXT,
ADD COLUMN     "viento_direccion" INTEGER,
ADD COLUMN     "viento_velocidad_x10" INTEGER;

-- AlterTable
ALTER TABLE "capturas" DROP COLUMN "indice_original",
DROP COLUMN "kg_captura",
DROP COLUMN "kg_descarte",
DROP COLUMN "observaciones_captura",
ADD COLUMN     "dato_captura_x100" INTEGER NOT NULL,
ADD COLUMN     "dato_descarte_x100" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "numero_orden" INTEGER NOT NULL,
ADD COLUMN     "piezas" INTEGER,
ADD COLUMN     "tipo_dato_captura" INTEGER NOT NULL,
ADD COLUMN     "tipo_dato_descarte" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "muestras" DROP COLUMN "fact_ponderacion",
DROP COLUMN "intervalo_mm",
DROP COLUMN "observaciones",
DROP COLUMN "peso_muestra_kg",
DROP COLUMN "primera_talla",
DROP COLUMN "tipo_muestra",
DROP COLUMN "total_mediciones",
DROP COLUMN "ultima_talla",
DROP COLUMN "unidad_largo",
ADD COLUMN     "carga_por_ejemplares" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "categoria" TEXT,
ADD COLUMN     "comentarios" TEXT,
ADD COLUMN     "con_estadio" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "discrimina_sexo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ejemplares_descartados" INTEGER,
ADD COLUMN     "ejemplares_por_kg" INTEGER,
ADD COLUMN     "hay_indeterminados" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "intervalo_x10" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "marea_producto_id" UUID,
ADD COLUMN     "modo_medicion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "numero_orden" INTEGER NOT NULL,
ADD COLUMN     "origen" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "peso_bruto_g" INTEGER,
ADD COLUMN     "peso_descartado_g" INTEGER,
ADD COLUMN     "peso_hembras_g" INTEGER,
ADD COLUMN     "peso_machos_g" INTEGER,
ADD COLUMN     "peso_muestra_g" INTEGER,
ADD COLUMN     "tipo" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "unidad_talla" TEXT NOT NULL DEFAULT 'cm';

-- AlterTable
ALTER TABLE "muestras_detalle_talla" DROP COLUMN "cantidad_hembras",
DROP COLUMN "cantidad_indet",
DROP COLUMN "cantidad_machos",
DROP COLUMN "cantidad_total",
DROP COLUMN "indice_original",
DROP COLUMN "talla_mm",
ADD COLUMN     "hembras" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "indeterminados" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "langostino_hembras_impregnadas" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "langostino_hembras_maduras" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "langostino_machos_maduros" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "machos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "talla_x10" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "submuestras" DROP COLUMN "contenido_estomacal",
DROP COLUMN "estadio_madurez",
DROP COLUMN "largo_estandar",
DROP COLUMN "largo_total",
DROP COLUMN "numero_ejemplar",
DROP COLUMN "observaciones_ejemplar",
DROP COLUMN "peso_gonadas_g",
DROP COLUMN "peso_total_g",
DROP COLUMN "replecion",
ADD COLUMN     "comentarios" TEXT,
ADD COLUMN     "edad" INTEGER,
ADD COLUMN     "estadio" INTEGER,
ADD COLUMN     "largo_estandar_mm" INTEGER,
ADD COLUMN     "largo_total_mm" INTEGER,
ADD COLUMN     "nro_ejemplar" INTEGER NOT NULL,
ADD COLUMN     "peso_eviscerado_gx10" INTEGER,
ADD COLUMN     "peso_gonada_gx10" INTEGER,
ADD COLUMN     "peso_higado_gx10" INTEGER,
ADD COLUMN     "peso_total_gx10" INTEGER,
ADD COLUMN     "replecion_gastrica" INTEGER;

-- AlterTable
ALTER TABLE "producciones" DROP COLUMN "especie_id",
DROP COLUMN "factor_conversion",
DROP COLUMN "kg_produccion",
DROP COLUMN "marea_id",
DROP COLUMN "producto",
ADD COLUMN     "bolsas" INTEGER,
ADD COLUMN     "cajas" INTEGER,
ADD COLUMN     "comentarios" TEXT,
ADD COLUMN     "etapa_id" UUID NOT NULL,
ADD COLUMN     "lance_id" UUID,
ADD COLUMN     "marea_producto_id" UUID NOT NULL,
ADD COLUMN     "numero_orden" INTEGER NOT NULL,
ADD COLUMN     "peso_g" INTEGER,
ADD COLUMN     "piezas" INTEGER;

-- CreateTable
CREATE TABLE "catalogo_equivalencias" (
    "id" UUID NOT NULL,
    "entidad" TEXT NOT NULL,
    "obs_uuid" UUID NOT NULL,
    "sigma_id" UUID NOT NULL,
    "clave_natural" TEXT,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalogo_equivalencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relaciones_largo_peso" (
    "id" UUID NOT NULL,
    "codigo_especie" TEXT NOT NULL,
    "sexo" INTEGER NOT NULL,
    "param_a" TEXT NOT NULL,
    "param_b" TEXT NOT NULL,
    "tipo_medida" TEXT NOT NULL,
    "observaciones" TEXT,

    CONSTRAINT "relaciones_largo_peso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estados_tiempo" (
    "codigo" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,

    CONSTRAINT "estados_tiempo_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "estados_mar" (
    "codigo" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,

    CONSTRAINT "estados_mar_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "productos_pesqueros" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "productos_pesqueros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grupos_contenido_gastrico" (
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "grupos_contenido_gastrico_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "mareas_datos" (
    "marea_id" UUID NOT NULL,
    "tipo_arte" TEXT NOT NULL DEFAULT 'arrastre',
    "tipo_buque" TEXT NOT NULL DEFAULT 'congelador',
    "peso_cajon_g" INTEGER,
    "observador" TEXT NOT NULL DEFAULT '',
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE,
    "comentarios" TEXT,
    "factor_captura_kg_m3_x100" INTEGER,

    CONSTRAINT "mareas_datos_pkey" PRIMARY KEY ("marea_id")
);

-- CreateTable
CREATE TABLE "mareas_artes" (
    "marea_id" UUID NOT NULL,
    "arte_id" UUID NOT NULL,

    CONSTRAINT "mareas_artes_pkey" PRIMARY KEY ("marea_id","arte_id")
);

-- CreateTable
CREATE TABLE "mareas_productos" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "especie_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "factor_conversion_x100" INTEGER,
    "factor_buque_x100" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "mareas_productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etapas_observadas" (
    "marea_etapa_id" UUID,
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "fecha_zarpada" DATE NOT NULL,
    "fecha_arribo" DATE,
    "puerto_zarpada_id" UUID,
    "puerto_arribo_id" UUID,
    "especie_objetivo_id" UUID,
    "capitan" TEXT,
    "oficial_pesca" TEXT,
    "oficial_cubierta" TEXT,
    "combustible_l" INTEGER,
    "tipo_maniobra" TEXT,
    "anio_marea_buque" INTEGER,
    "numero_marea_buque" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "etapas_observadas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lances_arrastre" (
    "lance_id" UUID NOT NULL,
    "red_id" UUID,
    "numero_redes" INTEGER,
    "velocidad_x10" INTEGER,
    "cable_filado_m" INTEGER,
    "abertura_vertical_x10" INTEGER,
    "distancia_alas_x10" INTEGER,
    "distancia_portones_x10" INTEGER,
    "profundidad_arte_x10" INTEGER,
    "espantapajaros" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "lances_arrastre_pkey" PRIMARY KEY ("lance_id")
);

-- CreateTable
CREATE TABLE "redes" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "arte_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "malla_copo_mm" INTEGER,
    "malla_alas_mm" INTEGER,
    "sobrecopo" BOOLEAN NOT NULL DEFAULT false,
    "malla_sobrecopo_mm" INTEGER,
    "calcetin" BOOLEAN NOT NULL DEFAULT false,
    "selectividad" BOOLEAN NOT NULL DEFAULT false,
    "relinga_superior_x10" INTEGER,
    "relinga_inferior_x10" INTEGER,
    "distancia_alas_x10" INTEGER,
    "distancia_portones_x10" INTEGER,
    "abertura_vertical_x10" INTEGER,
    "comentarios" TEXT,
    "hilo_alas_x10" INTEGER,
    "mallas_alas" INTEGER,
    "malla_cuadrada_mm" INTEGER,
    "hilo_cuadrada_x10" INTEGER,
    "mallas_cuadrada" INTEGER,
    "malla_cuerpo_mm" INTEGER,
    "hilo_cuerpo_x10" INTEGER,
    "mallas_cuerpo" INTEGER,
    "malla_antebolsa_mm" INTEGER,
    "hilo_antebolsa_x10" INTEGER,
    "mallas_antebolsa" INTEGER,
    "hilo_copo_x10" INTEGER,
    "mallas_copo" INTEGER,
    "portones_tipo" TEXT,
    "portones_peso_kg" INTEGER,
    "portones_area_x10" INTEGER,
    "tipo_red" TEXT,
    "cantidad_panos" INTEGER,
    "tipo_pano" TEXT,
    "peso_relinga_inferior_kg" INTEGER,
    "proteccion_relinga_inferior" TEXT,
    "largo_total_x10" INTEGER,
    "longitud_bridas_x10" INTEGER,
    "longitud_patentes_x10" INTEGER,
    "cantidad_flotadores" INTEGER,
    "diametro_flotadores_mm" INTEGER,
    "flotacion_kg" INTEGER,
    "longitud_copo_x10" INTEGER,
    "material_copo" TEXT,
    "cantidad_estrobos" INTEGER,
    "distancia_estrobos_x10" INTEGER,
    "malla_calcetin_mm" INTEGER,
    "parpalla" BOOLEAN NOT NULL DEFAULT false,
    "nombre_dispositivo" TEXT,

    CONSTRAINT "redes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lances_palangre" (
    "lance_id" UUID NOT NULL,
    "fecha_fin_filado" DATE,
    "hora_fin_filado" INTEGER,
    "grados_lat_fin_filado" INTEGER,
    "minutos_lat_fin_filado_x100" INTEGER,
    "grados_lon_fin_filado" INTEGER,
    "minutos_lon_fin_filado_x100" INTEGER,
    "profundidad_fin_filado_m" INTEGER,
    "fecha_virado" DATE,
    "hora_ini_virado" INTEGER,
    "grados_lat_ini_virado" INTEGER,
    "minutos_lat_ini_virado_x100" INTEGER,
    "grados_lon_ini_virado" INTEGER,
    "minutos_lon_ini_virado_x100" INTEGER,
    "profundidad_ini_virado_m" INTEGER,
    "rumbo_virado_grados" INTEGER,
    "palangre_id" UUID,
    "largo_linea_madre_m" INTEGER,
    "tramos_linea_madre" INTEGER,
    "anzuelos_total" INTEGER,
    "anzuelos_con_carnada" INTEGER,
    "anzuelos_sin_carnada" INTEGER,
    "carnada" TEXT,

    CONSTRAINT "lances_palangre_pkey" PRIMARY KEY ("lance_id")
);

-- CreateTable
CREATE TABLE "palangres" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "modalidad" TEXT,
    "material_linea_madre" TEXT,
    "largo_tramo_m" INTEGER,
    "anzuelos_por_tramo" INTEGER,
    "largo_brazolada_mx10" INTEGER,
    "separacion_brazoladas_mx10" INTEGER,
    "tipo_anzuelo" TEXT,
    "largo_anzuelo_mm" INTEGER,
    "ancho_anzuelo_mm" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "palangres_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "muestras_detalle_estadio" (
    "id" UUID NOT NULL,
    "muestra_id" UUID NOT NULL,
    "talla_x10" INTEGER NOT NULL,
    "sexo" INTEGER NOT NULL,
    "estadio" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,

    CONSTRAINT "muestras_detalle_estadio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items_contenido_gastrico" (
    "id" UUID NOT NULL,
    "ejemplar_id" UUID NOT NULL,
    "grupo_codigo" TEXT NOT NULL,
    "porcentaje_x10" INTEGER,
    "piezas" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "items_contenido_gastrico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "remanentes_produccion" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "especie_id" UUID NOT NULL,
    "remanente_g" INTEGER NOT NULL,

    CONSTRAINT "remanentes_produccion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fichas_buque" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "bandera" TEXT,
    "puerto_registro" TEXT,
    "matricula" TEXT,
    "senal_distintiva" TEXT,
    "empresa" TEXT,
    "numero_tripulantes" INTEGER,
    "eslora_x100" INTEGER,
    "manga_x100" INTEGER,
    "puntal_x100" INTEGER,
    "trb_x100" INTEGER,
    "trn_x100" INTEGER,
    "motor_principal_hp" INTEGER,
    "motor_principal_marca" TEXT,
    "auxiliares_kw" INTEGER,
    "auxiliares_numero" INTEGER,
    "auxiliares_marca" TEXT,
    "bodega_m3_x10" INTEGER,
    "bodega_tn_x10" INTEGER,
    "sistema_frio" TEXT,
    "sistema_frio_numero" INTEGER,
    "capacidad_frio_tn_dia_x10" INTEGER,
    "sistema_camaras" TEXT,
    "cantidad_cajones" INTEGER,
    "val_condiciones" INTEGER,
    "val_acceso" INTEGER,
    "val_oficiales" INTEGER,
    "val_tripulacion" INTEGER,
    "val_observaciones" TEXT,

    CONSTRAINT "fichas_buque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipos_buque" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "cantidad" INTEGER DEFAULT 1,
    "observaciones" TEXT,

    CONSTRAINT "equipos_buque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pozos_buque" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "geometria" TEXT NOT NULL,
    "cubicaje_m3_x100" INTEGER,
    "toneladas_x10" INTEGER,
    "cajones_totales" INTEGER,

    CONSTRAINT "pozos_buque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "piezas_pozo" (
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo_figura" TEXT NOT NULL,
    "operacion" TEXT NOT NULL,
    "largo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ancho" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "alto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "base_a" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "base_b" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diametro_d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diametro_dmenor" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "desvio_largo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "desvio_ancho" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fijada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "piezas_pozo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cotas_pozo" (
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "ax" DOUBLE PRECISION NOT NULL,
    "ay" DOUBLE PRECISION NOT NULL,
    "az" DOUBLE PRECISION NOT NULL,
    "bx" DOUBLE PRECISION NOT NULL,
    "by" DOUBLE PRECISION NOT NULL,
    "bz" DOUBLE PRECISION NOT NULL,
    "eje" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "cotas_pozo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cajones_buque" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "cubicaje_m3_x10000" INTEGER,
    "peso_kg_x10" INTEGER,

    CONSTRAINT "cajones_buque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "croquis_pozo" (
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,

    CONSTRAINT "croquis_pozo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notas_bitacora" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "texto" TEXT NOT NULL,

    CONSTRAINT "notas_bitacora_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "informes_marea" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "descripcion_artes" TEXT,
    "operatoria" TEXT,
    "tratamiento_captura" TEXT,
    "origen_datos" TEXT,
    "metodologia_estimacion" TEXT,
    "metodologia_muestreo" TEXT,
    "planta" TEXT,
    "comentarios_finales" TEXT,

    CONSTRAINT "informes_marea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."lotes_importacion" (
    "id" UUID NOT NULL,
    "marea_id" UUID NOT NULL,
    "archivo_id" UUID,
    "sha256" TEXT NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "formato" TEXT NOT NULL,
    "version_formato" INTEGER NOT NULL,
    "version_app" TEXT NOT NULL,
    "generado_en" TIMESTAMPTZ(6) NOT NULL,
    "estado" "import"."LoteEstado" NOT NULL DEFAULT 'RECIBIDO',
    "usuario_bloqueo_id" UUID,
    "fecha_bloqueo" TIMESTAMPTZ(6),
    "consolidado_por_id" UUID,
    "fecha_consolidacion" TIMESTAMPTZ(6),
    "motivo_reapertura" TEXT,
    "motivo_diferencia_cabecera" TEXT,
    "catalogos_originales" JSONB NOT NULL,
    "resumen_ingesta" JSONB,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lotes_importacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."importacion_cambios" (
    "id" UUID NOT NULL,
    "lote_id" UUID NOT NULL,
    "usuario_id" UUID,
    "fecha_hora" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tabla" TEXT NOT NULL,
    "registro_id" TEXT NOT NULL,
    "campo" TEXT NOT NULL,
    "valor_anterior" JSONB,
    "valor_nuevo" JSONB,
    "motivo" TEXT,
    "es_accion_masiva" BOOLEAN NOT NULL DEFAULT false,
    "lote_accion_id" UUID,

    CONSTRAINT "importacion_cambios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."importacion_advertencias_aceptadas" (
    "id" UUID NOT NULL,
    "lote_id" UUID NOT NULL,
    "codigo_regla" TEXT NOT NULL,
    "tabla" TEXT NOT NULL,
    "registro_id" TEXT,
    "campo" TEXT,
    "mensaje" TEXT NOT NULL,
    "comentario" TEXT NOT NULL,
    "usuario_id" UUID,
    "fecha_hora" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "importacion_advertencias_aceptadas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import"."imp_mareas_datos" (
    "lote_id" UUID NOT NULL,
    "tipo_arte" TEXT NOT NULL DEFAULT 'arrastre',
    "tipo_buque" TEXT NOT NULL DEFAULT 'congelador',
    "peso_cajon_g" INTEGER,
    "observador" TEXT NOT NULL DEFAULT '',
    "fecha_inicio" DATE,
    "fecha_fin" DATE,
    "comentarios" TEXT,
    "factor_captura_kg_m3_x100" INTEGER,

    CONSTRAINT "imp_mareas_datos_pkey" PRIMARY KEY ("lote_id")
);

-- CreateTable
CREATE TABLE "import"."imp_mareas_artes" (
    "lote_id" UUID NOT NULL,
    "arte_id" UUID NOT NULL,

    CONSTRAINT "imp_mareas_artes_pkey" PRIMARY KEY ("lote_id","arte_id")
);

-- CreateTable
CREATE TABLE "import"."imp_mareas_productos" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "especie_id" UUID,
    "producto_id" UUID,
    "factor_conversion_x100" INTEGER,
    "factor_buque_x100" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_mareas_productos_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_etapas_observadas" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "marea_etapa_id" UUID,
    "numero" INTEGER NOT NULL,
    "fecha_zarpada" DATE,
    "fecha_arribo" DATE,
    "puerto_zarpada_id" UUID,
    "puerto_arribo_id" UUID,
    "especie_objetivo_id" UUID,
    "capitan" TEXT,
    "oficial_pesca" TEXT,
    "oficial_cubierta" TEXT,
    "combustible_l" INTEGER,
    "tipo_maniobra" TEXT,
    "anio_marea_buque" INTEGER,
    "numero_marea_buque" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_etapas_observadas_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_lances" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "etapa_id" UUID NOT NULL,
    "nro_lance" INTEGER NOT NULL,
    "arte_id" UUID,
    "presenciado" BOOLEAN NOT NULL DEFAULT true,
    "fecha" DATE,
    "hora_ini" INTEGER,
    "fecha_fin" DATE,
    "hora_fin" INTEGER,
    "grados_lat_ini" INTEGER,
    "minutos_lat_ini_x100" INTEGER,
    "grados_lon_ini" INTEGER,
    "minutos_lon_ini_x100" INTEGER,
    "grados_lat_fin" INTEGER,
    "minutos_lat_fin_x100" INTEGER,
    "grados_lon_fin" INTEGER,
    "minutos_lon_fin_x100" INTEGER,
    "profundidad_ini_x10" INTEGER,
    "profundidad_fin_x10" INTEGER,
    "rumbo_grados" INTEGER,
    "estado_tiempo_codigo" INTEGER,
    "estado_mar_codigo" INTEGER,
    "viento_direccion" INTEGER,
    "viento_velocidad_x10" INTEGER,
    "temperatura_aire_x10" INTEGER,
    "temperatura_superficie_x10" INTEGER,
    "temperatura_fondo_x10" INTEGER,
    "presion_x10" INTEGER,
    "unidad_presion" TEXT,
    "captura_total_g" INTEGER,
    "descarte_total_g" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_lances_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_lances_arrastre" (
    "lote_id" UUID NOT NULL,
    "lance_id" UUID NOT NULL,
    "red_id" UUID,
    "numero_redes" INTEGER,
    "velocidad_x10" INTEGER,
    "cable_filado_m" INTEGER,
    "abertura_vertical_x10" INTEGER,
    "distancia_alas_x10" INTEGER,
    "distancia_portones_x10" INTEGER,
    "profundidad_arte_x10" INTEGER,
    "espantapajaros" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "imp_lances_arrastre_pkey" PRIMARY KEY ("lote_id","lance_id")
);

-- CreateTable
CREATE TABLE "import"."imp_redes" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "arte_id" UUID,
    "nombre" TEXT NOT NULL,
    "malla_copo_mm" INTEGER,
    "malla_alas_mm" INTEGER,
    "sobrecopo" BOOLEAN NOT NULL DEFAULT false,
    "malla_sobrecopo_mm" INTEGER,
    "calcetin" BOOLEAN NOT NULL DEFAULT false,
    "selectividad" BOOLEAN NOT NULL DEFAULT false,
    "relinga_superior_x10" INTEGER,
    "relinga_inferior_x10" INTEGER,
    "distancia_alas_x10" INTEGER,
    "distancia_portones_x10" INTEGER,
    "abertura_vertical_x10" INTEGER,
    "comentarios" TEXT,
    "hilo_alas_x10" INTEGER,
    "mallas_alas" INTEGER,
    "malla_cuadrada_mm" INTEGER,
    "hilo_cuadrada_x10" INTEGER,
    "mallas_cuadrada" INTEGER,
    "malla_cuerpo_mm" INTEGER,
    "hilo_cuerpo_x10" INTEGER,
    "mallas_cuerpo" INTEGER,
    "malla_antebolsa_mm" INTEGER,
    "hilo_antebolsa_x10" INTEGER,
    "mallas_antebolsa" INTEGER,
    "hilo_copo_x10" INTEGER,
    "mallas_copo" INTEGER,
    "portones_tipo" TEXT,
    "portones_peso_kg" INTEGER,
    "portones_area_x10" INTEGER,
    "tipo_red" TEXT,
    "cantidad_panos" INTEGER,
    "tipo_pano" TEXT,
    "peso_relinga_inferior_kg" INTEGER,
    "proteccion_relinga_inferior" TEXT,
    "largo_total_x10" INTEGER,
    "longitud_bridas_x10" INTEGER,
    "longitud_patentes_x10" INTEGER,
    "cantidad_flotadores" INTEGER,
    "diametro_flotadores_mm" INTEGER,
    "flotacion_kg" INTEGER,
    "longitud_copo_x10" INTEGER,
    "material_copo" TEXT,
    "cantidad_estrobos" INTEGER,
    "distancia_estrobos_x10" INTEGER,
    "malla_calcetin_mm" INTEGER,
    "parpalla" BOOLEAN NOT NULL DEFAULT false,
    "nombre_dispositivo" TEXT,

    CONSTRAINT "imp_redes_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_lances_palangre" (
    "lote_id" UUID NOT NULL,
    "lance_id" UUID NOT NULL,
    "fecha_fin_filado" DATE,
    "hora_fin_filado" INTEGER,
    "grados_lat_fin_filado" INTEGER,
    "minutos_lat_fin_filado_x100" INTEGER,
    "grados_lon_fin_filado" INTEGER,
    "minutos_lon_fin_filado_x100" INTEGER,
    "profundidad_fin_filado_m" INTEGER,
    "fecha_virado" DATE,
    "hora_ini_virado" INTEGER,
    "grados_lat_ini_virado" INTEGER,
    "minutos_lat_ini_virado_x100" INTEGER,
    "grados_lon_ini_virado" INTEGER,
    "minutos_lon_ini_virado_x100" INTEGER,
    "profundidad_ini_virado_m" INTEGER,
    "rumbo_virado_grados" INTEGER,
    "palangre_id" UUID,
    "largo_linea_madre_m" INTEGER,
    "tramos_linea_madre" INTEGER,
    "anzuelos_total" INTEGER,
    "anzuelos_con_carnada" INTEGER,
    "anzuelos_sin_carnada" INTEGER,
    "carnada" TEXT,

    CONSTRAINT "imp_lances_palangre_pkey" PRIMARY KEY ("lote_id","lance_id")
);

-- CreateTable
CREATE TABLE "import"."imp_palangres" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "modalidad" TEXT,
    "material_linea_madre" TEXT,
    "largo_tramo_m" INTEGER,
    "anzuelos_por_tramo" INTEGER,
    "largo_brazolada_mx10" INTEGER,
    "separacion_brazoladas_mx10" INTEGER,
    "tipo_anzuelo" TEXT,
    "largo_anzuelo_mm" INTEGER,
    "ancho_anzuelo_mm" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_palangres_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_capturas" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "lance_id" UUID NOT NULL,
    "numero_orden" INTEGER NOT NULL,
    "especie_id" UUID,
    "tipo_dato_captura" INTEGER NOT NULL,
    "dato_captura_x100" INTEGER NOT NULL,
    "tipo_dato_descarte" INTEGER NOT NULL DEFAULT 0,
    "dato_descarte_x100" INTEGER NOT NULL DEFAULT 0,
    "piezas" INTEGER,

    CONSTRAINT "imp_capturas_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_muestras" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "lance_id" UUID NOT NULL,
    "especie_id" UUID,
    "numero_orden" INTEGER NOT NULL,
    "tipo" INTEGER NOT NULL DEFAULT 1,
    "origen" INTEGER NOT NULL DEFAULT 0,
    "peso_muestra_g" INTEGER,
    "peso_bruto_g" INTEGER,
    "marea_producto_id" UUID,
    "categoria" TEXT,
    "peso_machos_g" INTEGER,
    "peso_hembras_g" INTEGER,
    "peso_descartado_g" INTEGER,
    "ejemplares_descartados" INTEGER,
    "unidad_talla" TEXT NOT NULL DEFAULT 'cm',
    "modo_medicion" INTEGER NOT NULL DEFAULT 0,
    "intervalo_x10" INTEGER NOT NULL DEFAULT 10,
    "discrimina_sexo" BOOLEAN NOT NULL DEFAULT true,
    "hay_indeterminados" BOOLEAN NOT NULL DEFAULT false,
    "con_estadio" BOOLEAN NOT NULL DEFAULT false,
    "carga_por_ejemplares" BOOLEAN NOT NULL DEFAULT false,
    "ejemplares_por_kg" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_muestras_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_muestras_detalle_talla" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "muestra_id" UUID NOT NULL,
    "talla_x10" INTEGER NOT NULL,
    "machos" INTEGER NOT NULL DEFAULT 0,
    "hembras" INTEGER NOT NULL DEFAULT 0,
    "indeterminados" INTEGER NOT NULL DEFAULT 0,
    "langostino_machos_maduros" INTEGER NOT NULL DEFAULT 0,
    "langostino_hembras_maduras" INTEGER NOT NULL DEFAULT 0,
    "langostino_hembras_impregnadas" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "imp_muestras_detalle_talla_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_muestras_detalle_estadio" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "muestra_id" UUID NOT NULL,
    "talla_x10" INTEGER NOT NULL,
    "sexo" INTEGER NOT NULL,
    "estadio" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,

    CONSTRAINT "imp_muestras_detalle_estadio_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_submuestras" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "muestra_id" UUID NOT NULL,
    "nro_ejemplar" INTEGER NOT NULL,
    "sexo" INTEGER,
    "estadio" INTEGER,
    "largo_total_mm" INTEGER,
    "largo_estandar_mm" INTEGER,
    "peso_total_gx10" INTEGER,
    "peso_gonada_gx10" INTEGER,
    "peso_higado_gx10" INTEGER,
    "peso_eviscerado_gx10" INTEGER,
    "replecion_gastrica" INTEGER,
    "edad" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_submuestras_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_items_contenido_gastrico" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "ejemplar_id" UUID NOT NULL,
    "grupo_codigo" TEXT NOT NULL,
    "porcentaje_x10" INTEGER,
    "piezas" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_items_contenido_gastrico_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_producciones" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "etapa_id" UUID NOT NULL,
    "fecha" DATE,
    "numero_orden" INTEGER NOT NULL,
    "marea_producto_id" UUID NOT NULL,
    "categoria" TEXT,
    "cajas" INTEGER,
    "bolsas" INTEGER,
    "piezas" INTEGER,
    "peso_g" INTEGER,
    "lance_id" UUID,
    "operarios" INTEGER,
    "comentarios" TEXT,

    CONSTRAINT "imp_producciones_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_remanentes_produccion" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "fecha" DATE,
    "especie_id" UUID,
    "remanente_g" INTEGER NOT NULL,

    CONSTRAINT "imp_remanentes_produccion_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_fichas_buque" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "bandera" TEXT,
    "puerto_registro" TEXT,
    "matricula" TEXT,
    "senal_distintiva" TEXT,
    "empresa" TEXT,
    "numero_tripulantes" INTEGER,
    "eslora_x100" INTEGER,
    "manga_x100" INTEGER,
    "puntal_x100" INTEGER,
    "trb_x100" INTEGER,
    "trn_x100" INTEGER,
    "motor_principal_hp" INTEGER,
    "motor_principal_marca" TEXT,
    "auxiliares_kw" INTEGER,
    "auxiliares_numero" INTEGER,
    "auxiliares_marca" TEXT,
    "bodega_m3_x10" INTEGER,
    "bodega_tn_x10" INTEGER,
    "sistema_frio" TEXT,
    "sistema_frio_numero" INTEGER,
    "capacidad_frio_tn_dia_x10" INTEGER,
    "sistema_camaras" TEXT,
    "cantidad_cajones" INTEGER,
    "val_condiciones" INTEGER,
    "val_acceso" INTEGER,
    "val_oficiales" INTEGER,
    "val_tripulacion" INTEGER,
    "val_observaciones" TEXT,

    CONSTRAINT "imp_fichas_buque_pkey" PRIMARY KEY ("lote_id")
);

-- CreateTable
CREATE TABLE "import"."imp_equipos_buque" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "cantidad" INTEGER DEFAULT 1,
    "observaciones" TEXT,

    CONSTRAINT "imp_equipos_buque_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_pozos_buque" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "geometria" TEXT NOT NULL,
    "cubicaje_m3_x100" INTEGER,
    "toneladas_x10" INTEGER,
    "cajones_totales" INTEGER,

    CONSTRAINT "imp_pozos_buque_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_piezas_pozo" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo_figura" TEXT NOT NULL,
    "operacion" TEXT NOT NULL,
    "largo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ancho" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "alto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "base_a" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "base_b" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diametro_d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diametro_dmenor" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "desvio_largo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "desvio_ancho" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pos_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rot_z" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fijada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "imp_piezas_pozo_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_cotas_pozo" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "ax" DOUBLE PRECISION NOT NULL,
    "ay" DOUBLE PRECISION NOT NULL,
    "az" DOUBLE PRECISION NOT NULL,
    "bx" DOUBLE PRECISION NOT NULL,
    "by" DOUBLE PRECISION NOT NULL,
    "bz" DOUBLE PRECISION NOT NULL,
    "eje" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "imp_cotas_pozo_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_cajones_buque" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "cubicaje_m3_x10000" INTEGER,
    "peso_kg_x10" INTEGER,

    CONSTRAINT "imp_cajones_buque_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_croquis_pozo" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "pozo_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,

    CONSTRAINT "imp_croquis_pozo_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_notas_bitacora" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "fecha" DATE,
    "texto" TEXT NOT NULL,

    CONSTRAINT "imp_notas_bitacora_pkey" PRIMARY KEY ("lote_id","id")
);

-- CreateTable
CREATE TABLE "import"."imp_informes_marea" (
    "lote_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "descripcion_artes" TEXT,
    "operatoria" TEXT,
    "tratamiento_captura" TEXT,
    "origen_datos" TEXT,
    "metodologia_estimacion" TEXT,
    "metodologia_muestreo" TEXT,
    "planta" TEXT,
    "comentarios_finales" TEXT,

    CONSTRAINT "imp_informes_marea_pkey" PRIMARY KEY ("lote_id")
);

-- CreateIndex
CREATE INDEX "catalogo_equivalencias_entidad_sigma_id_idx" ON "catalogo_equivalencias"("entidad", "sigma_id");

-- CreateIndex
CREATE UNIQUE INDEX "catalogo_equivalencias_entidad_obs_uuid_key" ON "catalogo_equivalencias"("entidad", "obs_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "relaciones_largo_peso_codigo_especie_sexo_tipo_medida_key" ON "relaciones_largo_peso"("codigo_especie", "sexo", "tipo_medida");

-- CreateIndex
CREATE UNIQUE INDEX "productos_pesqueros_codigo_key" ON "productos_pesqueros"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "mareas_productos_marea_id_especie_id_producto_id_key" ON "mareas_productos"("marea_id", "especie_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "etapas_observadas_marea_id_numero_key" ON "etapas_observadas"("marea_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "redes_marea_id_nombre_key" ON "redes"("marea_id", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "muestras_detalle_estadio_muestra_id_talla_x10_sexo_estadio_key" ON "muestras_detalle_estadio"("muestra_id", "talla_x10", "sexo", "estadio");

-- CreateIndex
CREATE UNIQUE INDEX "remanentes_produccion_marea_id_fecha_especie_id_key" ON "remanentes_produccion"("marea_id", "fecha", "especie_id");

-- CreateIndex
CREATE UNIQUE INDEX "fichas_buque_marea_id_key" ON "fichas_buque"("marea_id");

-- CreateIndex
CREATE INDEX "equipos_buque_marea_id_idx" ON "equipos_buque"("marea_id");

-- CreateIndex
CREATE INDEX "pozos_buque_marea_id_idx" ON "pozos_buque"("marea_id");

-- CreateIndex
CREATE INDEX "piezas_pozo_pozo_id_idx" ON "piezas_pozo"("pozo_id");

-- CreateIndex
CREATE INDEX "cotas_pozo_pozo_id_idx" ON "cotas_pozo"("pozo_id");

-- CreateIndex
CREATE INDEX "cajones_buque_marea_id_idx" ON "cajones_buque"("marea_id");

-- CreateIndex
CREATE UNIQUE INDEX "croquis_pozo_pozo_id_key" ON "croquis_pozo"("pozo_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_bitacora_marea_id_fecha_key" ON "notas_bitacora"("marea_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "informes_marea_marea_id_key" ON "informes_marea"("marea_id");

-- CreateIndex
CREATE INDEX "lotes_importacion_marea_id_idx" ON "import"."lotes_importacion"("marea_id");

-- CreateIndex
CREATE INDEX "lotes_importacion_marea_id_sha256_idx" ON "import"."lotes_importacion"("marea_id", "sha256");

-- CreateIndex
CREATE INDEX "importacion_cambios_lote_id_fecha_hora_idx" ON "import"."importacion_cambios"("lote_id", "fecha_hora");

-- CreateIndex
CREATE INDEX "importacion_cambios_lote_id_tabla_registro_id_idx" ON "import"."importacion_cambios"("lote_id", "tabla", "registro_id");

-- CreateIndex
CREATE INDEX "importacion_advertencias_aceptadas_lote_id_idx" ON "import"."importacion_advertencias_aceptadas"("lote_id");

-- CreateIndex
CREATE INDEX "imp_lances_lote_id_etapa_id_idx" ON "import"."imp_lances"("lote_id", "etapa_id");

-- CreateIndex
CREATE INDEX "imp_capturas_lote_id_lance_id_idx" ON "import"."imp_capturas"("lote_id", "lance_id");

-- CreateIndex
CREATE INDEX "imp_muestras_lote_id_lance_id_idx" ON "import"."imp_muestras"("lote_id", "lance_id");

-- CreateIndex
CREATE INDEX "imp_muestras_detalle_talla_lote_id_muestra_id_idx" ON "import"."imp_muestras_detalle_talla"("lote_id", "muestra_id");

-- CreateIndex
CREATE INDEX "imp_muestras_detalle_estadio_lote_id_muestra_id_idx" ON "import"."imp_muestras_detalle_estadio"("lote_id", "muestra_id");

-- CreateIndex
CREATE INDEX "imp_submuestras_lote_id_muestra_id_idx" ON "import"."imp_submuestras"("lote_id", "muestra_id");

-- CreateIndex
CREATE INDEX "imp_items_contenido_gastrico_lote_id_ejemplar_id_idx" ON "import"."imp_items_contenido_gastrico"("lote_id", "ejemplar_id");

-- CreateIndex
CREATE INDEX "imp_producciones_lote_id_etapa_id_idx" ON "import"."imp_producciones"("lote_id", "etapa_id");

-- CreateIndex
CREATE INDEX "imp_piezas_pozo_lote_id_pozo_id_idx" ON "import"."imp_piezas_pozo"("lote_id", "pozo_id");

-- CreateIndex
CREATE INDEX "imp_cotas_pozo_lote_id_pozo_id_idx" ON "import"."imp_cotas_pozo"("lote_id", "pozo_id");

-- CreateIndex
CREATE UNIQUE INDEX "especies_codigo_inidep_key" ON "especies"("codigo_inidep");

-- CreateIndex
CREATE UNIQUE INDEX "lances_etapa_id_nro_lance_key" ON "lances"("etapa_id", "nro_lance");

-- CreateIndex
CREATE UNIQUE INDEX "muestras_lance_id_numero_orden_key" ON "muestras"("lance_id", "numero_orden");

-- CreateIndex
CREATE UNIQUE INDEX "muestras_detalle_talla_muestra_id_talla_x10_key" ON "muestras_detalle_talla"("muestra_id", "talla_x10");

-- CreateIndex
CREATE UNIQUE INDEX "submuestras_muestra_id_nro_ejemplar_key" ON "submuestras"("muestra_id", "nro_ejemplar");

-- AddForeignKey
ALTER TABLE "relaciones_largo_peso" ADD CONSTRAINT "relaciones_largo_peso_codigo_especie_fkey" FOREIGN KEY ("codigo_especie") REFERENCES "especies"("codigo_inidep") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_datos" ADD CONSTRAINT "mareas_datos_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_artes" ADD CONSTRAINT "mareas_artes_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_artes" ADD CONSTRAINT "mareas_artes_arte_id_fkey" FOREIGN KEY ("arte_id") REFERENCES "artes_pesca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_productos" ADD CONSTRAINT "mareas_productos_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_productos" ADD CONSTRAINT "mareas_productos_especie_id_fkey" FOREIGN KEY ("especie_id") REFERENCES "especies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mareas_productos" ADD CONSTRAINT "mareas_productos_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos_pesqueros"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapas_observadas" ADD CONSTRAINT "etapas_observadas_marea_etapa_id_fkey" FOREIGN KEY ("marea_etapa_id") REFERENCES "mareas_etapas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapas_observadas" ADD CONSTRAINT "etapas_observadas_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapas_observadas" ADD CONSTRAINT "etapas_observadas_puerto_zarpada_id_fkey" FOREIGN KEY ("puerto_zarpada_id") REFERENCES "puertos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapas_observadas" ADD CONSTRAINT "etapas_observadas_puerto_arribo_id_fkey" FOREIGN KEY ("puerto_arribo_id") REFERENCES "puertos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etapas_observadas" ADD CONSTRAINT "etapas_observadas_especie_objetivo_id_fkey" FOREIGN KEY ("especie_objetivo_id") REFERENCES "especies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances" ADD CONSTRAINT "lances_etapa_id_fkey" FOREIGN KEY ("etapa_id") REFERENCES "etapas_observadas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances" ADD CONSTRAINT "lances_arte_id_fkey" FOREIGN KEY ("arte_id") REFERENCES "artes_pesca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances" ADD CONSTRAINT "lances_estado_tiempo_codigo_fkey" FOREIGN KEY ("estado_tiempo_codigo") REFERENCES "estados_tiempo"("codigo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances" ADD CONSTRAINT "lances_estado_mar_codigo_fkey" FOREIGN KEY ("estado_mar_codigo") REFERENCES "estados_mar"("codigo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances_arrastre" ADD CONSTRAINT "lances_arrastre_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances_arrastre" ADD CONSTRAINT "lances_arrastre_red_id_fkey" FOREIGN KEY ("red_id") REFERENCES "redes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redes" ADD CONSTRAINT "redes_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "redes" ADD CONSTRAINT "redes_arte_id_fkey" FOREIGN KEY ("arte_id") REFERENCES "artes_pesca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances_palangre" ADD CONSTRAINT "lances_palangre_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lances_palangre" ADD CONSTRAINT "lances_palangre_palangre_id_fkey" FOREIGN KEY ("palangre_id") REFERENCES "palangres"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "palangres" ADD CONSTRAINT "palangres_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capturas" ADD CONSTRAINT "capturas_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "muestras" ADD CONSTRAINT "muestras_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "muestras" ADD CONSTRAINT "muestras_marea_producto_id_fkey" FOREIGN KEY ("marea_producto_id") REFERENCES "mareas_productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "muestras_detalle_talla" ADD CONSTRAINT "muestras_detalle_talla_muestra_id_fkey" FOREIGN KEY ("muestra_id") REFERENCES "muestras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "muestras_detalle_estadio" ADD CONSTRAINT "muestras_detalle_estadio_muestra_id_fkey" FOREIGN KEY ("muestra_id") REFERENCES "muestras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submuestras" ADD CONSTRAINT "submuestras_muestra_id_fkey" FOREIGN KEY ("muestra_id") REFERENCES "muestras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_contenido_gastrico" ADD CONSTRAINT "items_contenido_gastrico_ejemplar_id_fkey" FOREIGN KEY ("ejemplar_id") REFERENCES "submuestras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_contenido_gastrico" ADD CONSTRAINT "items_contenido_gastrico_grupo_codigo_fkey" FOREIGN KEY ("grupo_codigo") REFERENCES "grupos_contenido_gastrico"("codigo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producciones" ADD CONSTRAINT "producciones_etapa_id_fkey" FOREIGN KEY ("etapa_id") REFERENCES "etapas_observadas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producciones" ADD CONSTRAINT "producciones_marea_producto_id_fkey" FOREIGN KEY ("marea_producto_id") REFERENCES "mareas_productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producciones" ADD CONSTRAINT "producciones_lance_id_fkey" FOREIGN KEY ("lance_id") REFERENCES "lances"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remanentes_produccion" ADD CONSTRAINT "remanentes_produccion_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remanentes_produccion" ADD CONSTRAINT "remanentes_produccion_especie_id_fkey" FOREIGN KEY ("especie_id") REFERENCES "especies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_buque" ADD CONSTRAINT "fichas_buque_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipos_buque" ADD CONSTRAINT "equipos_buque_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pozos_buque" ADD CONSTRAINT "pozos_buque_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "piezas_pozo" ADD CONSTRAINT "piezas_pozo_pozo_id_fkey" FOREIGN KEY ("pozo_id") REFERENCES "pozos_buque"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cotas_pozo" ADD CONSTRAINT "cotas_pozo_pozo_id_fkey" FOREIGN KEY ("pozo_id") REFERENCES "pozos_buque"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cajones_buque" ADD CONSTRAINT "cajones_buque_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "croquis_pozo" ADD CONSTRAINT "croquis_pozo_pozo_id_fkey" FOREIGN KEY ("pozo_id") REFERENCES "pozos_buque"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_bitacora" ADD CONSTRAINT "notas_bitacora_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_marea" ADD CONSTRAINT "informes_marea_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas_datos"("marea_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."lotes_importacion" ADD CONSTRAINT "lotes_importacion_marea_id_fkey" FOREIGN KEY ("marea_id") REFERENCES "mareas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."lotes_importacion" ADD CONSTRAINT "lotes_importacion_archivo_id_fkey" FOREIGN KEY ("archivo_id") REFERENCES "mareas_archivos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."lotes_importacion" ADD CONSTRAINT "lotes_importacion_usuario_bloqueo_id_fkey" FOREIGN KEY ("usuario_bloqueo_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."lotes_importacion" ADD CONSTRAINT "lotes_importacion_consolidado_por_id_fkey" FOREIGN KEY ("consolidado_por_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."importacion_cambios" ADD CONSTRAINT "importacion_cambios_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."importacion_cambios" ADD CONSTRAINT "importacion_cambios_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."importacion_advertencias_aceptadas" ADD CONSTRAINT "importacion_advertencias_aceptadas_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."importacion_advertencias_aceptadas" ADD CONSTRAINT "importacion_advertencias_aceptadas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_mareas_datos" ADD CONSTRAINT "imp_mareas_datos_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_mareas_artes" ADD CONSTRAINT "imp_mareas_artes_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_mareas_productos" ADD CONSTRAINT "imp_mareas_productos_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_etapas_observadas" ADD CONSTRAINT "imp_etapas_observadas_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_lances" ADD CONSTRAINT "imp_lances_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_lances_arrastre" ADD CONSTRAINT "imp_lances_arrastre_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_redes" ADD CONSTRAINT "imp_redes_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_lances_palangre" ADD CONSTRAINT "imp_lances_palangre_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_palangres" ADD CONSTRAINT "imp_palangres_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_capturas" ADD CONSTRAINT "imp_capturas_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_muestras" ADD CONSTRAINT "imp_muestras_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_muestras_detalle_talla" ADD CONSTRAINT "imp_muestras_detalle_talla_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_muestras_detalle_estadio" ADD CONSTRAINT "imp_muestras_detalle_estadio_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_submuestras" ADD CONSTRAINT "imp_submuestras_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_items_contenido_gastrico" ADD CONSTRAINT "imp_items_contenido_gastrico_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_producciones" ADD CONSTRAINT "imp_producciones_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_remanentes_produccion" ADD CONSTRAINT "imp_remanentes_produccion_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_fichas_buque" ADD CONSTRAINT "imp_fichas_buque_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_equipos_buque" ADD CONSTRAINT "imp_equipos_buque_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_pozos_buque" ADD CONSTRAINT "imp_pozos_buque_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_piezas_pozo" ADD CONSTRAINT "imp_piezas_pozo_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_cotas_pozo" ADD CONSTRAINT "imp_cotas_pozo_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_cajones_buque" ADD CONSTRAINT "imp_cajones_buque_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_croquis_pozo" ADD CONSTRAINT "imp_croquis_pozo_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_notas_bitacora" ADD CONSTRAINT "imp_notas_bitacora_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import"."imp_informes_marea" ADD CONSTRAINT "imp_informes_marea_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "import"."lotes_importacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
