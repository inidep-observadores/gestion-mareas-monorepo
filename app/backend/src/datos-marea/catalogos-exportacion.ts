import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { CLAVE_DEL_ARCHIVO, CatalogosDelLote } from './archivo-marea';
import { propiedadesDeCatalogo } from './armado-marea';
import { EntidadCatalogo } from './volcado-marea';
import { esElMismoBuque } from './conciliacion-marea.service';

/**
 * Catálogos del archivo que se devuelve a OBS 2027. Una fila que ya venía sale igual; una que se eligió en SIGMA sale con
 * el identificador que tiene en OBS 2027, para que al importarla no se cree de nuevo. Lo que OBS 2027 no conoce va con el
 * identificador de SIGMA, y allá se reconoce por su código o su nombre.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type NombreCatalogo = keyof CatalogosDelLote;
type Fila = Record<string, any>;

const EN_LA_SEMILLA: Partial<Record<NombreCatalogo, string>> = { buques: 'Buque', especies: 'Especie', puertos: 'Puerto', artes: 'ArtePesca', productos: 'Producto' };
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

let semilla: Record<string, Fila[]> | undefined;
/** Los catálogos con que nace toda instalación de OBS 2027. */
const catalogosDeObs = () =>
    (semilla ??= JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'prisma', 'data', 'obs2027-catalogos.json'), 'utf-8')) as Record<string, Fila[]>);

/** Con todas las claves del contrato y ninguna más. */
function completar(catalogo: NombreCatalogo, fila: Fila): Fila {
    return Object.fromEntries(
        Object.entries(propiedadesDeCatalogo(catalogo)).map(([clave, tipo]) => [clave, fila[clave] ?? (tipo.type === 'boolean' ? clave === 'activo' : null)]),
    );
}

function aGrados(valor: number | null): [number | null, number | null] {
    if (valor === null) return [null, null];
    const minutosX100 = Math.round(Math.abs(valor) * 6000);
    return [Math.floor(minutosX100 / 6000), minutosX100 % 6000];
}

export class CatalogosDeExportacion {
    /** Filas que puede necesitar el archivo, por catálogo e id de OBS 2027. */
    private readonly filas = new Map<NombreCatalogo, Map<string, Fila>>();
    private readonly sigmaDe = new Map<string, string>();
    private readonly obsDe = new Map<string, string>();

    private constructor(private readonly recibidos: CatalogosDelLote) {
        for (const [catalogo, filas] of Object.entries(recibidos) as [NombreCatalogo, Fila[]][]) {
            this.filas.set(catalogo, new Map(filas.map((f) => [f.id, completar(catalogo, f)])));
        }
        for (const [entidad, catalogo] of Object.entries(CLAVE_DEL_ARCHIVO) as [EntidadCatalogo, NombreCatalogo][]) {
            for (const { id, sigmaId } of recibidos[catalogo]) {
                if (!sigmaId) continue;
                this.sigmaDe.set(`${entidad}:${id}`, sigmaId);
                if (!this.obsDe.has(`${entidad}:${sigmaId}`)) this.obsDe.set(`${entidad}:${sigmaId}`, id);
            }
        }
    }

    /** `usados`: identificadores de SIGMA que aparecen en la marea. */
    static async preparar(tx: Prisma.TransactionClient, recibidos: CatalogosDelLote, usados: Record<EntidadCatalogo, Set<string>>) {
        const catalogos = new CatalogosDeExportacion(recibidos);
        const equivalencias = await tx.catalogoEquivalencia.findMany({ orderBy: { obsUuid: 'asc' } });
        for (const [entidad, ids] of Object.entries(usados) as [EntidadCatalogo, Set<string>][]) {
            const nuevos = [...ids].filter((id) => !catalogos.obsDe.has(`${entidad}:${id}`));
            if (!nuevos.length) continue;
            const catalogo = CLAVE_DEL_ARCHIVO[entidad];
            const deObs = new Map(catalogosDeObs()[EN_LA_SEMILLA[catalogo]!].map((f) => [f.id, f]));
            const deSigma = await CatalogosDeExportacion.leerDeSigma(tx, entidad, nuevos);
            for (const sigmaId of nuevos) {
                const conocida = equivalencias.map((e) => (e.entidad === entidad && e.sigmaId === sigmaId ? deObs.get(e.obsUuid) : undefined)).find(Boolean);
                const fila = conocida ?? deSigma.get(sigmaId);
                if (entidad === 'especie' && fila && !fila.codigoInidep) {
                    throw new BadRequestException(`OBS 2027 identifica las especies por su código INIDEP. Complételo en el catálogo para «${fila.nombreVulgar}».`);
                }
                if (!fila) throw new BadRequestException('La marea usa un elemento de catálogo que no puede enviarse a OBS 2027. Comuníquese con el administrador.');
                catalogos.filas.get(catalogo)!.set(fila.id, completar(catalogo, fila));
                catalogos.obsDe.set(`${entidad}:${sigmaId}`, fila.id);
            }
        }
        return catalogos;
    }

    private static async leerDeSigma(tx: Prisma.TransactionClient, entidad: EntidadCatalogo, ids: string[]): Promise<Map<string, Fila>> {
        const where = { id: { in: ids } };
        let filas: Fila[] = [];
        if (entidad === 'especie') {
            filas = await tx.especie.findMany({ where });
        } else if (entidad === 'puerto') {
            filas = (await tx.puerto.findMany({ where })).map((p) => {
                const [gradosLat, minutosLatX100] = aGrados(p.latitud);
                const [gradosLon, minutosLonX100] = aGrados(p.longitud);
                return { ...p, codigo: p.codigoInterno, orden: p.orden ?? 0, gradosLat, minutosLatX100, gradosLon, minutosLonX100 };
            });
        } else if (entidad === 'producto') {
            filas = await tx.productoPesquero.findMany({ where });
        }
        // Un arte sin equivalente no se puede inventar: de su tipo dependen los datos del lance
        return new Map(filas.map((f) => [f.id, f]));
    }

    traducir = (entidad: EntidadCatalogo, sigmaId: string, recibido?: string): string =>
        recibido && this.sigmaDe.get(`${entidad}:${recibido}`) === sigmaId ? recibido : this.obsDe.get(`${entidad}:${sigmaId}`)!;

    /** El buque de SIGMA: el mismo que trajo el archivo, el de OBS 2027 que le corresponde o, si no existe, uno nuevo. */
    async resolverBuque(tx: Prisma.TransactionClient, recibidoId: string, buque: Prisma.BuqueGetPayload<object>): Promise<string> {
        const recibido = this.recibidos.buques.find((b) => b.id === recibidoId);
        if (esElMismoBuque(recibido, buque)) return recibido.id;
        const equivalencia = await tx.catalogoEquivalencia.findFirst({ where: { entidad: 'buque', sigmaId: buque.id }, orderBy: { obsUuid: 'asc' } });
        const fila =
            (equivalencia && catalogosDeObs().Buque.find((b) => b.id === equivalencia.obsUuid)) ??
            catalogosDeObs().Buque.find((b) => esElMismoBuque(b as any, buque)) ??
            {
                id: buque.id,
                nombre: buque.nombreBuque,
                matricula: buque.matricula,
                mmsi: buque.mmsi,
                esloraX100: buque.esloraM === null ? null : Math.round(Number(buque.esloraM) * 100),
                potencia: buque.potenciaHp,
            };
        this.filas.get('buques')!.set(fila.id, completar('buques', fila));
        return fila.id;
    }

    /** Solo las filas que la marea usa, también las que nombran sus historiales. */
    async paraElArchivo(tx: Prisma.TransactionClient, marea: object): Promise<CatalogosDelLote> {
        const nombrados = new Set(JSON.stringify(marea).match(UUID));
        const usadas = (catalogo: NombreCatalogo) =>
            [...this.filas.get(catalogo)!.values()].filter((f) => nombrados.has(f.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
        const especies = usadas('especies');
        const conRelacion = new Set(this.recibidos.especies.map((e) => e.codigoInidep));
        const agregadas = await tx.relacionLargoPeso.findMany({
            where: { codigoEspecie: { in: especies.map((e) => e.codigoInidep).filter((c) => !conRelacion.has(c)) } },
        });
        const codigos = new Set(especies.map((e) => e.codigoInidep));
        const deObs = catalogosDeObs().RelacionLargoPeso;
        const relaciones = [
            ...[...this.filas.get('relacionesLargoPeso')!.values()].filter((r) => codigos.has(r.codigoEspecie)),
            ...agregadas.map((r) => {
                const misma = deObs.find((o) => o.codigoEspecie === r.codigoEspecie && o.sexo === r.sexo && o.tipoMedida === r.tipoMedida);
                return completar('relacionesLargoPeso', { ...r, id: misma?.id ?? r.id });
            }),
        ];
        return {
            buques: usadas('buques'),
            especies,
            relacionesLargoPeso: relaciones.sort((a, b) => (a.id < b.id ? -1 : 1)),
            puertos: usadas('puertos'),
            artes: usadas('artes'),
            productos: usadas('productos'),
        };
    }
}
