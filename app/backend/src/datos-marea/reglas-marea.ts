import type { RelacionDeMarea } from './curva-largo-peso';
import {
    ARTE_FONDO,
    ARTE_MEDIA_AGUA,
    ARTE_PALANGRE_FONDO,
    ARTE_POTERAS,
    ARTE_TANGONES,
    BalanceDiario,
    CODIGO_ILLEX,
    CODIGO_LANGOSTINO,
    CapturaDelDia,
    Hallazgo,
    PRODUCTOS_BLOCK,
    RelacionLargoPeso,
    TIPOS_EQUIPO,
    advertencia,
    balanceAcumulado,
    balanceDiario,
    calcularCapturas,
    categoriasDeCombinacion,
    controlProporcion,
    diasFaltantesDeEtapa,
    ejemplaresDe,
    error,
    esCalamar,
    esProduccionEnBolsas,
    estadioMaximo,
    fechaDeCaptura,
    finDePotera,
    instante,
    pesoPromedioCajonG,
    produccionDuplicada,
    rangoMuestraMm,
    resumenTallas,
    validarArrastre,
    validarBlocksMuestreados,
    validarCajon,
    validarCapturas,
    validarCargaPorEjemplares,
    validarCategoriaPropia,
    validarDias,
    validarDibujo,
    validarEjemplar,
    validarEjemplarCalamar,
    validarEquipo,
    validarEsfuerzoPotera,
    validarEtapas,
    validarFactorCaptura,
    validarFechaEnEtapa,
    validarFichaBuque,
    validarJornada,
    validarLance,
    validarLancesDelDia,
    validarMarea,
    validarMareaProducto,
    validarMuestra,
    validarMuestraCalamar,
    validarNumeroRedes,
    validarPalangre,
    validarPalangreDelLance,
    validarPalangreMarea,
    validarPozo,
    validarProduccionDeLance,
    validarProporcion,
    validarRed,
    validarRedDelLance,
    validarRegistroBolsas,
    validarRegistroLangostino,
    validarRegistroProduccion,
    validarSubmuestra,
    validarTallasBlock,
    validarTiemposLance,
    validarToma,
} from '../obs-domain';

/**
 * Revisa una marea completa como lo hace OBS 2027: las reglas que aplica al guardar cada registro y su informe de
 * consistencia, con los mismos códigos, niveles y textos. No usa la base: recibe la marea en el formato del archivo.
 *
 * Los controles de consistencia que en OBS 2027 no tienen código propio llevan BR-GEN-003, la regla del informe.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type ModuloCorreccion = 'marea' | 'lances' | 'muestras' | 'produccion' | 'buque';

/** Dónde está el problema, para poder ir al registro y al campo. */
export interface Ubicacion {
    tabla: string;
    modulo: ModuloCorreccion;
    registroId?: string;
    lanceId?: string;
    muestraId?: string;
    nroLance?: number;
    especieNombre?: string;
    fecha?: string;
    etiqueta?: string;
}

export type HallazgoDeMarea = Hallazgo & Ubicacion;

export interface CatalogosDeReglas {
    especie: (id: string) => { codigoInidep: string | null; nombreVulgar: string } | undefined;
    /** Código del producto. */
    producto: (id: string) => string | undefined;
    /** Relaciones largo-peso de una especie, por su código INIDEP. */
    relaciones: (codigoInidep: string) => RelacionLargoPeso[];
    gruposContenido?: Set<string>;
}

const TIPO_DE_ARTE: Record<string, string> = {
    [ARTE_FONDO]: 'arrastre',
    [ARTE_MEDIA_AGUA]: 'arrastre',
    [ARTE_TANGONES]: 'arrastre',
    [ARTE_PALANGRE_FONDO]: 'palangre',
    [ARTE_POTERAS]: 'poteras',
};

/** BR-PRO-005: tolerancia del balance de masa, en % ×100. */
const TOLERANCIA_X100 = 500;
const CONSISTENCIA = 'BR-GEN-003';

const kg = (g: number) => (Math.round(g / 10) / 100).toFixed(2).replace('.', ',');
const fechaCorta = (f: string | null) => f?.split('-').reverse().join('/') ?? 'Sin fecha';
const agrupar = <T>(lista: T[], clave: (x: T) => string) => {
    const grupos = new Map<string, T[]>();
    for (const x of lista) grupos.set(clave(x), [...(grupos.get(clave(x)) ?? []), x]);
    return grupos;
};

function leerCategorias(texto: string | null): string[] {
    try {
        const categorias = JSON.parse(texto ?? '[]');
        return Array.isArray(categorias) ? categorias : [];
    } catch {
        return [];
    }
}

class Revision {
    readonly hallazgos: HallazgoDeMarea[] = [];
    /** Reglas propias de SIGMA, que OBS 2027 no aplica. */
    readonly propios: HallazgoDeMarea[] = [];
    private readonly lances: any[];
    private readonly poteras: boolean;
    private readonly palangre: boolean;
    private readonly fresquero: boolean;
    private readonly combinaciones: Map<string, any>;

    constructor(
        private readonly marea: any,
        private readonly catalogos: CatalogosDeReglas,
        private readonly hoy: string,
    ) {
        this.poteras = marea.tipoArte === 'poteras';
        this.palangre = marea.tipoArte === 'palangre';
        this.fresquero = marea.tipoBuque === 'fresquero';
        this.lances = marea.etapas
            .flatMap((e: any) => e.lances)
            .sort((a: any, b: any) => a.nroLance - b.nroLance)
            // Calamar: el fin no se guarda, sale del inicio y del tiempo de pesca
            .map((l: any) => (l.potera ? { ...l, ...finDePotera(l, l.potera.minutosPesca) } : l));
        this.combinaciones = new Map(
            marea.productos.map((p: any) => {
                const especie = p.especieId ? catalogos.especie(p.especieId) : undefined;
                const codigo = (p.productoId && catalogos.producto(p.productoId)) || '';
                const { fijas, lista } = categoriasDeCombinacion(especie?.codigoInidep, codigo, leerCategorias(p.categorias));
                return [p.id, { ...p, codigoEspecie: especie?.codigoInidep, especie: this.nombre(p.especieId), codigo, fijas, lista }];
            }),
        );
    }

    revisar(): this {
        this.revisarMarea();
        this.revisarEtapas();
        this.revisarBuque();
        this.revisarProductos();
        this.revisarLances();
        this.revisarDias();
        this.revisarMuestras();
        this.revisarProduccion();
        return this;
    }

    private agregar(lista: Hallazgo[], lugar: Ubicacion): void {
        for (const h of lista) this.hallazgos.push({ ...h, ...lugar });
    }

    private nombre(especieId: string | null | undefined): string {
        return (especieId && this.catalogos.especie(especieId)?.nombreVulgar) || 'Sin especie';
    }

    private caeEnEtapa(fecha: string): any {
        return this.marea.etapas.find((e: any) => !validarFechaEnEtapa(fecha, e).length);
    }

    // ── Marea, etapas y artes ────────────────────────────────────────────────

    private revisarMarea(): void {
        const m = this.marea;
        const pesoCajonG = this.fresquero ? pesoPromedioCajonG(m.cajones, m.pesoCajonG) : null;
        const lugar: Ubicacion = { tabla: 'imp_mareas_datos', modulo: 'marea', registroId: m.id, etiqueta: 'Marea' };
        this.agregar(
            validarMarea(
                { ...m, pesoCajonG },
                {
                    artes: m.artes.map((id: string) => ({ id, tipo: TIPO_DE_ARTE[id] ?? m.tipoArte })),
                    artesUsadas: this.lances.flatMap((l) => l.arteId ?? []),
                    tieneLances: this.lances.length > 0,
                },
            ),
            lugar,
        );
        this.agregar(validarFactorCaptura(m.factorCapturaKgM3X100), lugar);
        if (!m.fechaFin) this.agregar([advertencia(CONSISTENCIA, 'La marea no tiene fecha de fin.', 'fechaFin')], lugar);
        if (!m.etapas.length) this.agregar([error(CONSISTENCIA, 'La marea no tiene etapas.', 'etapas')], lugar);
        if (!this.lances.length) this.agregar([advertencia(CONSISTENCIA, 'La marea no tiene lances.', 'lances')], { ...lugar, modulo: 'lances' });
        else if (!this.lances.some((l) => l.muestras.length)) {
            this.agregar([advertencia(CONSISTENCIA, 'La marea no tiene muestras cargadas.', 'muestras')], { ...lugar, modulo: 'muestras' });
        }
        if (this.fresquero && !pesoCajonG) {
            this.agregar([advertencia('BR-CAJ-005', 'Falta el peso del cajón: cargue los cajones medidos con su peso.', 'pesoCajonG')], {
                ...lugar,
                modulo: 'buque',
                etiqueta: 'Cajones',
            });
        }

        const otrosNombres = (lista: any[], id: string) => lista.filter((x) => x.id !== id).map((x) => x.nombre ?? '');
        if (m.tipoArte === 'arrastre') {
            for (const r of m.redes) {
                this.agregar(validarRed({ ...r, nombre: r.nombre ?? '' }, { otrosNombres: otrosNombres(m.redes, r.id), artesMarea: m.artes }), {
                    tabla: 'imp_redes', modulo: 'marea', registroId: r.id, etiqueta: `Red «${r.nombre ?? ''}»`,
                });
            }
        }
        if (this.palangre) {
            for (const p of m.palangres) {
                this.agregar(validarPalangreMarea({ nombre: p.nombre ?? '' }, otrosNombres(m.palangres, p.id)), {
                    tabla: 'imp_palangres', modulo: 'marea', registroId: p.id, etiqueta: `Palangre «${p.nombre ?? ''}»`,
                });
            }
        }
    }

    private revisarEtapas(): void {
        const { etapas } = this.marea;
        const lugarDe = (e: any): Ubicacion => ({ tabla: 'imp_etapas_observadas', modulo: 'marea', registroId: e?.id, etiqueta: e ? `Etapa ${e.numero}` : 'Etapas' });
        for (const h of validarEtapas(this.marea, etapas)) {
            // La etapa es la última que nombra el mensaje; el de números repetidos no nombra ninguna
            const numero = h.mensaje.match(/\d+(?=\D*$)/)?.[0];
            const etapa = numero
                ? etapas.find((e: any) => String(e.numero) === numero)
                : etapas.find((e: any, i: number) => etapas.findIndex((o: any) => o.numero === e.numero) !== i);
            this.agregar([h], lugarDe(etapa));
        }
        for (const e of etapas) {
            const avisos: Hallazgo[] = [];
            if (!e.fechaArribo) avisos.push(advertencia('BR-MAR-007', 'Falta la fecha de arribo.', 'fechaArribo'));
            if (!e.capitan) avisos.push(advertencia(CONSISTENCIA, 'Falta el capitán.', 'capitan'));
            if (!e.lances.length) avisos.push(advertencia(CONSISTENCIA, 'La etapa no tiene lances.', 'lances'));
            this.agregar(avisos, lugarDe(e));
        }
    }

    // ── Buque ────────────────────────────────────────────────────────────────

    private revisarBuque(): void {
        const m = this.marea;
        const ficha: Ubicacion = { tabla: 'imp_fichas_buque', modulo: 'buque', registroId: m.ficha?.id, etiqueta: 'Ficha del buque' };
        this.agregar(m.ficha ? validarFichaBuque(m.ficha) : [advertencia(CONSISTENCIA, 'Falta la ficha del buque.')], ficha);
        if (!m.informe) {
            this.agregar([advertencia(CONSISTENCIA, 'Todavía no se escribieron los textos del informe final.')], {
                tabla: 'imp_informes_marea', modulo: 'buque', etiqueta: 'Informe final',
            });
        }
        for (const e of m.equipos) {
            const tipo = TIPOS_EQUIPO.find((t) => t.codigo === e.tipo)?.nombre ?? 'Equipo';
            this.agregar(validarEquipo(e, m.equipos.filter((o: any) => o.id !== e.id)), {
                tabla: 'imp_equipos_buque', modulo: 'buque', registroId: e.id, etiqueta: `Instrumental · ${tipo}`,
            });
        }
        m.pozos.forEach((p: any, i: number) => {
            this.agregar([...validarPozo(p, i), ...(p.piezas.length ? validarDibujo(p.piezas, 0) : [])], {
                tabla: 'imp_pozos_buque', modulo: 'buque', registroId: p.id, etiqueta: `Pozo ${p.geometria || i + 1}`,
            });
        });
        m.cajones.forEach((c: any, i: number) => {
            this.agregar(validarCajon(c, i), { tabla: 'imp_cajones_buque', modulo: 'buque', registroId: c.id, etiqueta: `Cajón ${c.nombre || i + 1}` });
        });
        const dibujados = m.pozos.filter((p: any) => p.piezas.length);
        if (dibujados.length && m.factorCapturaKgM3X100 === null) {
            this.agregar(
                [
                    advertencia(
                        'BR-CUB-001',
                        `Hay pozos dibujados en el Cubicador pero la marea no tiene factor de captura: las toneladas de los pozos no se calcularon (${dibujados.map((p: any) => p.geometria).join(', ')}).`,
                        'factorCapturaKgM3X100',
                    ),
                ],
                { tabla: 'imp_mareas_datos', modulo: 'buque', registroId: m.id, etiqueta: 'Pozos' },
            );
        }
    }

    // ── Productos de la marea ────────────────────────────────────────────────

    private revisarProductos(): void {
        const usados = new Set(this.marea.etapas.flatMap((e: any) => e.produccion).map((r: any) => this.claveProducto(r.mareaProductoId)));
        const grupos = agrupar([...this.combinaciones.values()], (c) => this.claveProducto(c.id));
        for (const c of this.combinaciones.values()) {
            const h = validarMareaProducto(c);
            if (!c.especieId) h.push(error('BR-PRO-001', 'Falta la especie', 'especieId'));
            if (!c.productoId) h.push(error('BR-PRO-001', 'Falta el producto', 'productoId'));
            // BR-PRO-007 y 017: un producto se repite solo para cambiar de factor, y uno solo está en uso
            const otras = grupos.get(this.claveProducto(c.id))!.filter((o) => o.id !== c.id);
            if (otras.some((o) => o.factorConversionX100 === c.factorConversionX100)) {
                h.push(error('BR-PRO-007', 'Ya hay otro factor igual para esa especie y ese producto.', 'factorConversionX100'));
            } else if (!c.enDesuso && otras.some((o) => !o.enDesuso)) {
                h.push(error('BR-PRO-007', 'Esa especie y ese producto ya están cargados en la marea.', 'productoId'));
            }
            if (!this.poteras && !usados.has(this.claveProducto(c.id))) {
                h.push(advertencia(CONSISTENCIA, 'No tiene registros de producción.', 'registros'));
            }
            this.agregar(h, {
                tabla: 'imp_mareas_productos', modulo: 'produccion', registroId: c.id, especieNombre: c.especie, etiqueta: `${c.especie} · ${c.codigo || 'Sin producto'}`,
            });
        }
    }

    /** Con varios factores, un producto es el mismo. Uno sin completar no se compara con otro. */
    private claveProducto(mareaProductoId: string): string {
        const c = this.combinaciones.get(mareaProductoId);
        return c?.especieId && c.productoId ? `${c.especieId}|${c.productoId}` : mareaProductoId;
    }

    // ── Lances ───────────────────────────────────────────────────────────────

    private lugarDelLance(l: any): Ubicacion {
        return { tabla: 'imp_lances', modulo: 'lances', registroId: l.id, lanceId: l.id, nroLance: l.nroLance, fecha: l.fecha, etiqueta: `Lance ${l.nroLance}` };
    }

    private revisarLances(): void {
        let finVirado: number | null = null;
        this.lances.forEach((l, i) => {
            const lugar = this.lugarDelLance(l);
            const otros = this.lances.filter((o) => o.id !== l.id);
            if (!l.fecha) {
                // Sin fecha no se puede comparar con otros lances ni con las etapas
                this.agregar(validarLance(l, { otrosNumeros: otros.map((o) => o.nroLance), artesMarea: this.marea.artes }), lugar);
                this.revisarCapturas(l, lugar);
                return;
            }
            const anterior = this.lances[i - 1]?.fecha ? this.lances[i - 1] : null;
            const comunes = validarLance(l, {
                otrosNumeros: otros.map((o) => o.nroLance),
                anterior,
                artesMarea: this.marea.artes,
                arriboEtapa: this.caeEnEtapa(l.fecha)?.fechaArribo ?? null,
                hoy: this.hoy,
                palangre: this.palangre,
            });
            // En poteras el orden de inicio y fin lo controla BR-CAL-011
            this.agregar(this.poteras ? comunes.filter((h) => h.codigo !== 'BR-LAN-005') : comunes, lugar);
            if (!this.caeEnEtapa(l.fecha)) this.agregar([error('BR-MAR-008', `La fecha ${fechaCorta(l.fecha)} no cae en ninguna etapa.`, 'fecha')], lugar);

            if (this.poteras) {
                this.agregar(
                    [
                        ...validarTiemposLance(l, l.potera?.minutosPesca),
                        ...validarLancesDelDia(l.fecha, otros.map((o) => o.fecha)),
                        ...validarEsfuerzoPotera(l, l.potera),
                    ],
                    { ...lugar, tabla: 'imp_lances_potera' },
                );
            } else if (this.palangre) {
                const p = l.palangre ?? {};
                this.agregar(
                    [
                        ...validarPalangre(l, p, anterior?.palangre ? { lance: anterior, palangre: anterior.palangre } : null),
                        ...validarPalangreDelLance(p, this.marea.palangres.find((x: any) => x.id === p.palangreId)),
                    ],
                    { ...lugar, tabla: 'imp_lances_palangre' },
                );
                finVirado = this.controlarSolapamiento(l, finVirado);
            } else {
                const a = l.arrastre ?? {};
                this.agregar(
                    [...validarArrastre(l, a), ...validarRedDelLance({ arteId: l.arteId, redId: a.redId }, this.marea.redes), ...validarNumeroRedes(l.arteId, a.numeroRedes)],
                    { ...lugar, tabla: 'imp_lances_arrastre' },
                );
            }
            this.revisarCapturas(l, lugar);
        });
    }

    /**
     * Regla propia, heredada de ControlMareas. OBS 2027 admite varias líneas en el agua (BR-PAL-003 solo compara los filados),
     * así que se informa aparte y no impide consolidar.
     */
    private controlarSolapamiento(l: any, finAnterior: number | null): number | null {
        if (finAnterior !== null && l.fecha && l.horaIni !== null && instante({ fecha: l.fecha, hora: l.horaIni }) < finAnterior) {
            this.propios.push({
                ...advertencia('CM-PAL-001', 'El filado empieza antes de que termine el virado del lance anterior.', 'horaIni'),
                ...this.lugarDelLance(l),
                tabla: 'imp_lances_palangre',
            });
        }
        return l.fechaFin && l.horaFin !== null ? instante({ fecha: l.fechaFin, hora: l.horaFin }) : finAnterior;
    }

    private revisarCapturas(l: any, lugar: Ubicacion): void {
        const items: any[] = l.capturas;
        const deCaptura = (i: number): Ubicacion => ({
            ...lugar, tabla: 'imp_capturas', registroId: items[i].id, especieNombre: this.nombre(items[i].especieId), etiqueta: `${lugar.etiqueta} · ${this.nombre(items[i].especieId)}`,
        });
        items.forEach((c, i) => {
            if (!c.especieId) this.agregar([error('BR-CAP-001', 'Falta la especie', 'especieId')], deCaptura(i));
        });
        // El que no tiene especie no se repite con otro
        const conEspecie = items.map((c, i) => ({ ...c, especieId: c.especieId ?? `sin especie ${i}` }));
        const DATO: Record<string, string> = { especie: 'especieId', individuos: 'piezas', descarte: 'datoDescarteX100' };
        for (const h of validarCapturas(conEspecie, {
            capturaTotalG: l.capturaTotalG,
            tipoArte: this.marea.tipoArte,
            nombreEspecie: (id) => this.catalogos.especie(id)?.nombreVulgar,
            codigoEspecie: (id) => this.catalogos.especie(id)?.codigoInidep ?? undefined,
        })) {
            // «descarte-2» es la columna y el renglón de la grilla de OBS 2027
            const [, dato, renglon] = h.campo?.match(/^(especie|individuos|descarte)-(\d+)$/) ?? [];
            if (dato) this.agregar([{ ...h, campo: DATO[dato] }], deCaptura(Number(renglon)));
            else this.agregar([h], lugar);
        }
        // En poteras la captura de calamar se calcula: un día puede no tenerla todavía
        if (this.poteras) return;
        const { capturaG } = calcularCapturas(items, l.capturaTotalG);
        if (!capturaG && !l.capturaTotalG) this.agregar([advertencia(CONSISTENCIA, 'No tiene captura cargada.', 'capturaTotalG')], lugar);
        else if (capturaG === null) this.agregar([advertencia('BR-CAP-005', 'La captura por especie no se pudo calcular.', 'capturas')], lugar);
    }

    /** Calamar: la planilla pide una fila por cada día, con lance o sin pesca. */
    private revisarDias(): void {
        if (!this.poteras) return;
        const deLances = this.lances.flatMap((l) => l.fecha ?? []);
        const jornadas = this.marea.etapas.flatMap((e: any) => e.jornadasSinPesca);
        jornadas.forEach((j: any, i: number) => {
            const h = validarJornada(j, deLances);
            if (!j.fecha) h.push(error('BR-CAL-014', 'Falta la fecha', 'fecha'));
            else if (!this.caeEnEtapa(j.fecha)) h.push(error('BR-MAR-008', `La fecha ${fechaCorta(j.fecha)} no cae en ninguna etapa.`, 'fecha'));
            if (j.fecha && jornadas.findIndex((o: any) => o.fecha === j.fecha) !== i) h.push(error('BR-CAL-014', 'Ese día ya está cargado', 'fecha'));
            this.agregar(h, { tabla: 'imp_jornadas_sin_pesca', modulo: 'lances', registroId: j.id, fecha: j.fecha, etiqueta: `Día sin pesca ${fechaCorta(j.fecha)}` });
        });
        const registrados = [...deLances, ...jornadas.flatMap((j: any) => j.fecha ?? [])];
        for (const e of this.marea.etapas) {
            if (!e.fechaZarpada) continue;
            this.agregar(validarDias(diasFaltantesDeEtapa(e, registrados, this.hoy)), {
                tabla: 'imp_etapas_observadas', modulo: 'lances', registroId: e.id, etiqueta: `Etapa ${e.numero}`,
            });
        }
    }

    // ── Muestras y submuestras ───────────────────────────────────────────────

    private revisarMuestras(): void {
        for (const l of this.lances) for (const m of l.muestras) this.revisarMuestra(m, l);
        if (!this.poteras) return;
        // El muestreo de blocks es de toda la marea
        const clase = (mareaProductoId: string, categoria: string | null) => {
            const c = this.combinaciones.get(mareaProductoId);
            const esBlock = c?.codigoEspecie === CODIGO_ILLEX && (PRODUCTOS_BLOCK as readonly string[]).includes(c.codigo) && c.categoriasBlock.length;
            return `${esBlock ? c.codigo : ''} ${categoria ?? ''}`;
        };
        const muestreados = this.lances.flatMap((l) => l.muestras).filter((m) => m.origen === 2).map((m) => clase(m.mareaProductoId, m.categoria));
        const producidos = this.marea.etapas
            .flatMap((e: any) => e.produccion)
            .filter((r: any) => r.lanceId && r.cajas && r.categoria)
            .map((r: any) => clase(r.mareaProductoId, r.categoria));
        this.agregar(validarBlocksMuestreados(muestreados, producidos), {
            tabla: 'imp_mareas_datos', modulo: 'muestras', registroId: this.marea.id, etiqueta: 'Muestreo de blocks',
        });
    }

    private revisarMuestra(m: any, l: any): void {
        const especie = m.especieId ? this.catalogos.especie(m.especieId) : undefined;
        const codigoEspecie = especie?.codigoInidep ?? undefined;
        const lugar: Ubicacion = {
            ...this.lugarDelLance(l), tabla: 'imp_muestras', modulo: 'muestras', registroId: m.id, muestraId: m.id,
            especieNombre: this.nombre(m.especieId), etiqueta: `Lance ${l.nroLance} · ${this.nombre(m.especieId)}`,
        };
        const block = this.poteras && m.origen === 2;
        const biologica = !block && (this.poteras || (esCalamar(codigoEspecie) && m.cargaPorEjemplares && m.unidadTalla === 'mm' && m.origen === 0));
        // Cargada por ejemplares, las tallas salen de la submuestra
        const [frecuencias, estadios] = m.cargaPorEjemplares ? [[], []] : [m.frecuencias, m.frecuenciasEstadio];
        const datos = { ...m, cantidadEjemplares: m.ejemplares.length };
        const producto = m.origen === 2 && m.mareaProductoId ? { producto: this.combinacionDeMuestra(m.mareaProductoId) } : {};

        if (this.poteras) {
            // El calamar no se controla contra la captura del lance y el peso de la balanza es opcional
            this.agregar(validarMuestra(datos, frecuencias, { codigoEspecie, ...producto }, estadios).filter((h) => h.codigo !== 'BR-MUE-007'), lugar);
            if (block ? codigoEspecie !== CODIGO_ILLEX || m.cargaPorEjemplares : !esCalamar(codigoEspecie) || !m.cargaPorEjemplares || m.origen !== 0) {
                this.agregar(
                    [error('BR-MUE-012', 'En una marea de poteras se cargan muestras biológicas de calamar, ejemplar por ejemplar, o blocks de producción', 'cargaPorEjemplares')],
                    lugar,
                );
            }
            if (block) {
                const tallas = m.frecuencias.filter((f: any) => ejemplaresDe(f) > 0).map((f: any) => f.tallaX10 / 10);
                this.agregar(validarTallasBlock(m.categoria ?? '', tallas), lugar);
            } else if (!m.fechaToma || m.horaToma === null) {
                this.agregar([error('BR-CAL-012', 'Faltan la fecha y la hora de la toma de la muestra', m.fechaToma ? 'horaToma' : 'fechaToma')], lugar);
            }
        } else {
            const calculo = calcularCapturas(l.capturas, l.capturaTotalG);
            const i = m.especieId ? l.capturas.findIndex((c: any) => c.especieId === m.especieId) : -1;
            const item = i < 0 ? undefined : calculo.items[i];
            // La de captura se compara con la captura de la especie; la de descarte, con su descarte
            const contra = m.origen === 0 ? item?.capturaG : m.origen === 1 ? item?.descarteG : undefined;
            this.agregar(validarMuestra(datos, frecuencias, { codigoEspecie, especieConCaptura: i >= 0, capturaEspecieG: contra ?? null, ...producto }, estadios), lugar);
        }
        if (biologica) {
            this.agregar([...validarToma(l, m.fechaToma, m.horaToma, this.poteras), ...validarMuestraCalamar(m.ejemplares, m.pesoMuestraG)], lugar);
        }
        this.revisarEjemplares(m, codigoEspecie, biologica, lugar);
    }

    private combinacionDeMuestra(id: string): { especieId: string; categorias: string[] | null } | null {
        const c = this.combinaciones.get(id);
        return c ? { especieId: c.especieId, categorias: c.lista } : null;
    }

    private revisarEjemplares(m: any, codigoEspecie: string | undefined, biologica: boolean, lugar: Ubicacion): void {
        if (!m.ejemplares.length) return;
        // El peso del conjunto de una muestra biológica de calamar lo controla BR-CAL-010
        const conjunto = validarSubmuestra(m.ejemplares, { tipoMuestra: m.origen === 1 ? 2 : 1, pesoMuestraG: biologica ? null : m.pesoMuestraG });
        this.agregar(conjunto, lugar);

        const resumen = resumenTallas(m.frecuencias);
        const contexto = {
            codigoEspecie,
            estadioMaximo: estadioMaximo(codigoEspecie),
            // Cargada por ejemplares, las tallas salen de ellos: no hay un rango con el que compararlos
            rangoMm: m.cargaPorEjemplares ? null : rangoMuestraMm(resumen.minimaX10, resumen.maximaX10, m.intervaloX10, m.unidadTalla),
            // Las relaciones largo-peso valen para el largo habitual de la especie
            relaciones: codigoEspecie && (biologica || m.modoMedicion === 0) ? this.catalogos.relaciones(codigoEspecie) : [],
        };
        for (const e of m.ejemplares) {
            const contenido: any[] = e.contenidoGastrico;
            const h = validarEjemplar({ ...e, contenido }, contexto);
            // Con la curva propia de la marea, el aviso lo dice: el peso esperado no sale del catálogo
            if (contexto.relaciones.some((r: RelacionDeMarea) => r.propia && r.sexo === e.sexo)) {
                const quienes = e.sexo === 1 ? 'los machos' : 'las hembras';
                for (const x of h) if (x.codigo === 'BR-SUB-012') x.mensaje = x.mensaje.replace('por largo-peso', `por la curva de ${quienes} de esta marea`);
            }
            if (biologica) h.push(...validarEjemplarCalamar(e, { sinMedidasSexuales: m.sinMedidasSexuales }));
            // En el calamar, BR-CAL-001 ya pide el largo de manto, el sexo y el estadío
            if (m.cargaPorEjemplares && (!biologica || m.modoMedicion === 1)) h.push(...validarCargaPorEjemplares([e], m));
            for (const { grupoCodigo } of contenido) {
                if (this.catalogos.gruposContenido?.has(grupoCodigo) === false) {
                    h.push(error('BR-SUB-008', `El grupo ${grupoCodigo} no está en el catálogo de contenido gástrico`, 'contenido'));
                }
            }
            this.agregar(h, { ...lugar, tabla: 'imp_submuestras', registroId: e.id });
        }
        if (!m.cargaPorEjemplares && codigoEspecie !== CODIGO_LANGOSTINO) {
            this.agregar(validarProporcion(controlProporcion(m.frecuencias, m.ejemplares, m.intervaloX10, m.unidadTalla).filas), lugar);
        }
    }

    // ── Producción ───────────────────────────────────────────────────────────

    private revisarProduccion(): void {
        const registros: any[] = this.marea.etapas.flatMap((e: any) => e.produccion);
        const lances = new Map(this.lances.map((l) => [l.id, l]));
        const repetidos = new Set(produccionDuplicada(registros.map((r) => ({ ...r, mareaProductoId: this.claveProducto(r.mareaProductoId) }))));
        registros.forEach((r, i) => {
            const c = this.combinaciones.get(r.mareaProductoId);
            const h = validarRegistroProduccion(r);
            if (c && !this.poteras) {
                if (c.codigoEspecie === CODIGO_LANGOSTINO) h.push(...validarRegistroLangostino(r, c.codigo, c.lista ?? []));
                else if (esProduccionEnBolsas(c.codigoEspecie, c.codigo)) h.push(...validarRegistroBolsas(r, c.codigo));
                else if (!c.fijas) h.push(...validarCategoriaPropia(r.categoria, c.lista ?? []));
            }
            const lance = r.lanceId && lances.get(r.lanceId);
            if (!r.fecha) h.push(error('BR-PRO-001', 'Falta la fecha', 'fecha'));
            else if (lance?.fecha) h.push(...validarProduccionDeLance(r.fecha, lance));
            if (repetidos.has(i)) h.push(error('BR-PRO-004', 'Hay otro registro igual: mismo día, especie, producto y categoría', 'categoria'));
            // Los blocks de un lance llevan su fecha: si está fuera de las etapas, ya se informa en el lance
            if (r.fecha && !this.caeEnEtapa(r.fecha) && !(this.poteras && lance?.fecha === r.fecha)) h.push(error('BR-MAR-008', `La fecha ${fechaCorta(r.fecha)} no cae en ninguna etapa.`, 'fecha'));
            this.agregar(h, {
                tabla: 'imp_producciones', modulo: 'produccion', registroId: r.id, fecha: r.fecha, especieNombre: c?.especie ?? 'Sin especie',
                etiqueta: `${fechaCorta(r.fecha)} · ${c?.especie ?? 'Sin especie'} ${c?.codigo ?? ''}`.trim(),
            });
        });
        this.revisarBalance(registros);
    }

    private revisarBalance(registros: any[]): void {
        // Solo las especies que el buque elabora en la marea
        const elaboradas = new Set([...this.combinaciones.values()].flatMap((c) => c.especieId ?? []));
        const capturas = this.lances.filter((l) => l.fecha).flatMap((l): CapturaDelDia[] => {
            const { items } = calcularCapturas(l.capturas, l.capturaTotalG);
            return l.capturas.flatMap((c: any, i: number) =>
                elaboradas.has(c.especieId)
                    ? [{ fecha: fechaDeCaptura(l), especieId: c.especieId, capturaG: items[i].capturaG ?? 0, descarteG: items[i].descarteG ?? 0 }]
                    : [],
            );
        });
        const produccion = registros.flatMap((r) => {
            const c = this.combinaciones.get(r.mareaProductoId);
            return !r.fecha || !c?.especieId || c.factorConversionX100 === null
                ? []
                : [{ fecha: r.fecha, especieId: c.especieId, pesoG: r.pesoG ?? 0, factorConversionX100: c.factorConversionX100 }];
        });
        const filas: BalanceDiario[] = this.palangre
            ? balanceAcumulado(capturas, produccion, TOLERANCIA_X100)
            : balanceDiario(capturas, produccion, this.marea.remanentes, TOLERANCIA_X100);
        for (const b of filas) {
            const h = b.hallazgos.map((x): Hallazgo => ({ ...x, campo: x.campo ?? 'remanenteG' }));
            // Lo que no se elaboró ni se declaró. En palangre el balance es acumulado: solo cuenta el aviso del cierre
            if (!this.palangre && b.diferenciaG > Math.round((b.disponibleG * TOLERANCIA_X100) / 10_000)) {
                const porcentaje = ((b.diferenciaG / b.disponibleG) * 100).toFixed(1).replace('.', ',');
                h.push(
                    advertencia(
                        'BR-PRO-012',
                        `Captura disponible ${kg(b.disponibleG)} kg y producción ${kg(b.reconstruidaG)} kg (peso vivo): faltan ${kg(b.diferenciaG)} kg (${porcentaje} %) sin remanente declarado.`,
                        'remanenteG',
                    ),
                );
            }
            const especie = this.nombre(b.especieId);
            // El día y la especie son la clave del renglón: puede no haber un remanente declarado al que apuntar
            this.agregar(h, {
                tabla: 'imp_remanentes_produccion', modulo: 'produccion', registroId: `${b.fecha}|${b.especieId}`, fecha: b.fecha, especieNombre: especie,
                etiqueta: `${fechaCorta(b.fecha)} · ${especie}`,
            });
        }
    }
}

/** `hoy`: AAAA-MM-DD. La marea va en el formato del archivo, con los identificadores de arte de OBS 2027. */
export function revisarMarea(marea: any, catalogos: CatalogosDeReglas, hoy: string): { hallazgos: HallazgoDeMarea[]; propios: HallazgoDeMarea[] } {
    const { hallazgos, propios } = new Revision(marea, catalogos, hoy).revisar();
    return { hallazgos, propios };
}
