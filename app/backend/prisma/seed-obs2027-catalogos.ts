import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

dotenv.config();

function getDatabaseUrl(): string {
    let url = process.env.DATABASE_URL;
    if (url) {
        url = url.trim().replace(/^["']|["']$/g, '');
        url = url.replace(/\${(\w+)}/g, (_, v) => process.env[v] || '');
    }
    if (!url || url.includes('${') || (!url.startsWith('postgresql://') && !url.startsWith('postgres://'))) {
        const user = process.env.DB_USERNAME || 'postgres';
        const rawPass = process.env.DB_PASSWORD || '';
        const pass = rawPass ? encodeURIComponent(rawPass) : '';
        const host = process.env.DB_HOST || 'localhost';
        const port = process.env.DB_PORT || '5432';
        const name = process.env.DB_NAME || 'mareas_db';
        const auth = pass ? `${user}:${pass}` : user;
        url = `postgresql://${auth}@${host}:${port}/${name}`;
    }
    return url;
}

function normalizarTexto(val?: string | null): string {
    if (!val) return '';
    return val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
}

const ARTE_CODIGO_SIGMA: Record<string, number> = {
    '01a26814-7366-7000-8a0d-2edf2a966e85': 2,  // Arrastre de fondo
    '01a26814-7366-7001-a4dc-9b98b88c5b51': 6,  // Arrastre de media agua (pelágica)
    '01a26814-7366-7002-b4b3-57a1adfc0b89': 14, // Arrastre con tangones
    '01a26814-7366-7003-9c6d-b09b0b0dfd67': 16, // Palangre de fondo
    '01a26814-7366-7004-9a4b-89422cfab3b6': 11, // Poteras
};

interface ObsCatalogos {
    ArtePesca: Array<{ id: string; nombre: string; tipo: string }>;
    EstadoTiempo: Array<{ codigo: number; descripcion: string }>;
    EstadoMar: Array<{ codigo: number; descripcion: string }>;
    GrupoContenidoGastrico: Array<{ codigo: string; descripcion: string; categoria: string; orden: number }>;
    Producto: Array<{ id: string; codigo: string; descripcion: string | null; orden: number; activo: boolean }>;
    Puerto: Array<{ id: string; nombre: string; codigo: string | null }>;
    Buque: Array<{ id: string; nombre: string; matricula: string | null }>;
    Especie: Array<{
        id: string;
        codigoInidep: string;
        codigoFao: string | null;
        nombreCientifico: string;
        nombreVulgar: string;
        frecuente: boolean;
    }>;
    RelacionLargoPeso: Array<{
        id: string;
        codigoEspecie: string;
        sexo: number;
        paramA: string;
        paramB: string;
        tipoMedida: string;
        observaciones: string | null;
    }>;
}

async function main() {
    const pool = new Pool({ connectionString: getDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });

    try {
        const jsonPath = path.join(__dirname, 'data', 'obs2027-catalogos.json');
        const raw = fs.readFileSync(jsonPath, 'utf-8');
        const catalogos: ObsCatalogos = JSON.parse(raw);

        console.log('Iniciando sincronización de catálogos OBS 2027 → SIGMA...');

        // 1. Estados del tiempo (1–9)
        for (const et of catalogos.EstadoTiempo || []) {
            await prisma.estadoTiempo.upsert({
                where: { codigo: et.codigo },
                create: { codigo: et.codigo, descripcion: et.descripcion },
                update: { descripcion: et.descripcion },
            });
        }
        console.log(`✔ EstadoTiempo: ${catalogos.EstadoTiempo?.length ?? 0} registros.`);

        // 2. Estados del mar (0–12)
        for (const em of catalogos.EstadoMar || []) {
            await prisma.estadoMar.upsert({
                where: { codigo: em.codigo },
                create: { codigo: em.codigo, descripcion: em.descripcion },
                update: { descripcion: em.descripcion },
            });
        }
        console.log(`✔ EstadoMar: ${catalogos.EstadoMar?.length ?? 0} registros.`);

        // 3. Grupos de contenido gástrico
        for (const g of catalogos.GrupoContenidoGastrico || []) {
            await prisma.grupoContenidoGastrico.upsert({
                where: { codigo: g.codigo },
                create: {
                    codigo: g.codigo,
                    descripcion: g.descripcion,
                    categoria: g.categoria,
                    orden: g.orden,
                },
                update: {
                    descripcion: g.descripcion,
                    categoria: g.categoria,
                    orden: g.orden,
                },
            });
        }
        console.log(`✔ GrupoContenidoGastrico: ${catalogos.GrupoContenidoGastrico?.length ?? 0} registros.`);

        // 4. Productos pesqueros + equivalencias
        for (const p of catalogos.Producto || []) {
            // Solo el catálogo general: un producto propio de una marea puede tener el mismo código
            const existente = await prisma.productoPesquero.findFirst({ where: { codigo: p.codigo, mareaId: null } });
            const datos = { descripcion: p.descripcion, orden: p.orden, activo: p.activo };
            const prod = existente
                ? await prisma.productoPesquero.update({ where: { id: existente.id }, data: datos })
                : await prisma.productoPesquero.create({ data: { codigo: p.codigo, ...datos } });
            await prisma.catalogoEquivalencia.upsert({
                where: { entidad_obsUuid: { entidad: 'producto', obsUuid: p.id } },
                create: { entidad: 'producto', obsUuid: p.id, sigmaId: prod.id, claveNatural: p.codigo },
                update: { sigmaId: prod.id, claveNatural: p.codigo },
            });
        }
        console.log(`✔ ProductoPesquero: ${catalogos.Producto?.length ?? 0} registros.`);

        // 5. Artes de pesca -> equivalencias (prioridad SIGMA)
        const artesSigma = await prisma.artePesca.findMany();
        const arteByCodigo = new Map(artesSigma.map(a => [a.codigoNumerico, a]));
        let artesMapeadas = 0;
        for (const arteObs of catalogos.ArtePesca || []) {
            const codNum = ARTE_CODIGO_SIGMA[arteObs.id];
            const arteSigma = codNum !== undefined ? arteByCodigo.get(codNum) : undefined;
            if (arteSigma) {
                await prisma.catalogoEquivalencia.upsert({
                    where: { entidad_obsUuid: { entidad: 'arte', obsUuid: arteObs.id } },
                    create: { entidad: 'arte', obsUuid: arteObs.id, sigmaId: arteSigma.id, claveNatural: String(codNum) },
                    update: { sigmaId: arteSigma.id, claveNatural: String(codNum) },
                });
                artesMapeadas++;
            }
        }
        console.log(`✔ Equivalencias Artes: ${artesMapeadas}/${catalogos.ArtePesca?.length ?? 0}.`);

        // 6. Puertos -> equivalencias por codigoInterno o nombre normalizado
        const puertosSigma = await prisma.puerto.findMany();
        const puertoByCod = new Map(puertosSigma.filter(p => p.codigoInterno).map(p => [p.codigoInterno!.trim(), p]));
        const puertoByNombre = new Map(puertosSigma.map(p => [normalizarTexto(p.nombre), p]));
        let puertosMapeados = 0;
        for (const pObs of catalogos.Puerto || []) {
            const match = (pObs.codigo ? puertoByCod.get(pObs.codigo.trim()) : undefined)
                ?? puertoByNombre.get(normalizarTexto(pObs.nombre));
            if (match) {
                await prisma.catalogoEquivalencia.upsert({
                    where: { entidad_obsUuid: { entidad: 'puerto', obsUuid: pObs.id } },
                    create: { entidad: 'puerto', obsUuid: pObs.id, sigmaId: match.id, claveNatural: pObs.codigo ?? pObs.nombre },
                    update: { sigmaId: match.id, claveNatural: pObs.codigo ?? pObs.nombre },
                });
                puertosMapeados++;
            }
        }
        console.log(`✔ Equivalencias Puertos: ${puertosMapeados}/${catalogos.Puerto?.length ?? 0}.`);

        // 7. Buques -> equivalencias por matrícula o nombre normalizado
        const buquesSigma = await prisma.buque.findMany();
        const buqueByMat = new Map(buquesSigma.map(b => [normalizarTexto(b.matricula), b]));
        const buqueByNom = new Map(buquesSigma.map(b => [normalizarTexto(b.nombreBuque), b]));
        let buquesMapeados = 0;
        for (const bObs of catalogos.Buque || []) {
            const match = (bObs.matricula ? buqueByMat.get(normalizarTexto(bObs.matricula)) : undefined)
                ?? buqueByNom.get(normalizarTexto(bObs.nombre));
            if (match) {
                await prisma.catalogoEquivalencia.upsert({
                    where: { entidad_obsUuid: { entidad: 'buque', obsUuid: bObs.id } },
                    create: { entidad: 'buque', obsUuid: bObs.id, sigmaId: match.id, claveNatural: bObs.matricula ?? bObs.nombre },
                    update: { sigmaId: match.id, claveNatural: bObs.matricula ?? bObs.nombre },
                });
                buquesMapeados++;
            }
        }
        console.log(`✔ Equivalencias Buques: ${buquesMapeados}/${catalogos.Buque?.length ?? 0}.`);

        // 8. Especies -> poblar codigoInidep en SIGMA (prioridad SIGMA; crea las faltantes)
        const especiesSigma = await prisma.especie.findMany();
        const espByInidep = new Map(especiesSigma.filter(e => e.codigoInidep).map(e => [e.codigoInidep!, e]));
        // Por nombre científico, y solo las que no tienen código. El nombre vulgar no identifica: hay cuatro «Centolla»
        const espSinCodigo = new Map(especiesSigma.filter(e => !e.codigoInidep).map(e => [normalizarTexto(e.nombreCientifico), e]));

        let espActualizadas = 0;
        let espCreadas = 0;
        for (const eObs of catalogos.Especie || []) {
            let match = espByInidep.get(eObs.codigoInidep)
                ?? espSinCodigo.get(normalizarTexto(eObs.nombreCientifico));

            if (match) {
                if (!match.codigoInidep) {
                    match = await prisma.especie.update({
                        where: { id: match.id },
                        data: { codigoInidep: eObs.codigoInidep },
                    });
                    espByInidep.set(eObs.codigoInidep, match);
                    espSinCodigo.delete(normalizarTexto(eObs.nombreCientifico));
                    espActualizadas++;
                }
            } else {
                match = await prisma.especie.create({
                    data: {
                        codigo: `INIDEP-${eObs.codigoInidep}`,
                        codigoInidep: eObs.codigoInidep,
                        nombreCientifico: eObs.nombreCientifico,
                        nombreVulgar: eObs.nombreVulgar,
                        activo: true,
                    },
                });
                espByInidep.set(eObs.codigoInidep, match);
                espCreadas++;
            }

            await prisma.catalogoEquivalencia.upsert({
                where: { entidad_obsUuid: { entidad: 'especie', obsUuid: eObs.id } },
                create: { entidad: 'especie', obsUuid: eObs.id, sigmaId: match.id, claveNatural: eObs.codigoInidep },
                update: { sigmaId: match.id, claveNatural: eObs.codigoInidep },
            });
        }
        console.log(`✔ Especies: ${espActualizadas} actualizadas con codigoInidep, ${espCreadas} creadas.`);

        // 9. Relaciones Largo-Peso
        let rlpCount = 0;
        for (const rlp of catalogos.RelacionLargoPeso || []) {
            if (!espByInidep.has(rlp.codigoEspecie)) continue;
            await prisma.relacionLargoPeso.upsert({
                where: {
                    codigoEspecie_sexo_tipoMedida: {
                        codigoEspecie: rlp.codigoEspecie,
                        sexo: rlp.sexo,
                        tipoMedida: rlp.tipoMedida,
                    },
                },
                create: {
                    codigoEspecie: rlp.codigoEspecie,
                    sexo: rlp.sexo,
                    paramA: rlp.paramA,
                    paramB: rlp.paramB,
                    tipoMedida: rlp.tipoMedida,
                    observaciones: rlp.observaciones,
                },
                update: {
                    paramA: rlp.paramA,
                    paramB: rlp.paramB,
                    observaciones: rlp.observaciones,
                },
            });
            rlpCount++;
        }
        console.log(`✔ RelacionLargoPeso: ${rlpCount} registros.`);
    } finally {
        await prisma.$disconnect();
        await pool.end();
    }
}

main().catch((err) => {
    console.error('Error sincronizando catálogos OBS 2027:', err);
    process.exit(1);
});
