-- El control largo-peso (BR-SUB-012) se puede desactivar en una marea
ALTER TABLE "import"."imp_mareas_datos" ADD COLUMN "control_largo_peso" BOOLEAN NOT NULL DEFAULT true;
