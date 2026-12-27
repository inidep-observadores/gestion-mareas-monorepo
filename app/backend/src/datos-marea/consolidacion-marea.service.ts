import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { LoteEstado } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MareaEstado } from '../mareas/mareas.constants';
import { ConciliacionMareaService } from './conciliacion-marea.service';
import { ValidacionMareaService } from './validacion-marea.service';
import { ConsolidarLoteDto } from './dto/correccion-marea.dto';
import { calcularCapturas } from '../obs-domain';

function fmtFecha(d: Date | null | undefined): string | null {
    if (!d) return null;
    return d.toISOString().slice(0, 10);
}

@Injectable()
export class ConsolidacionMareaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly validacionService: ValidacionMareaService,
        private readonly conciliacionService: ConciliacionMareaService,
    ) {}

    async consolidarLote(loteId: string, dto: ConsolidarLoteDto, usuarioId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: {
                marea: { include: { estadoActual: true, etapas: true } },
                mareaDatos: true,
                artes: true,
                productos: true,
                etapas: true,
                redes: true,
                palangres: true,
                lances: true,
                lancesArrastre: true,
                lancesPalangre: true,
                capturas: true,
                muestras: true,
                detallesTalla: true,
                detallesEstadio: true,
                submuestras: true,
                contenidosGastricos: true,
                producciones: true,
                remanentes: true,
                fichaBuque: true,
                equiposBuque: true,
                pozosBuque: true,
                piezasPozo: true,
                cotasPozo: true,
                croquisPozo: true,
                cajonesBuque: true,
                notasBitacora: true,
                informeMarea: true,
            },
        });

        if (!lote) throw new NotFoundException('No se encontró el lote de importación.');
        if (lote.estado === LoteEstado.CONSOLIDADO) {
            throw new ConflictException('El lote ya se encuentra consolidado.');
        }
        if (lote.estado === LoteEstado.REEMPLAZADO || lote.estado === LoteEstado.DESESTIMADO) {
            throw new ConflictException(`Un lote en estado ${lote.estado} no puede consolidarse.`);
        }
        if (!lote.mareaDatos) {
            throw new BadRequestException('El lote no contiene datos de cabecera de marea.');
        }

        await this.conciliacionService.exigirConciliada(loteId);

        // Un registro cargado en SIGMA puede haber quedado sin estos datos
        if (lote.capturas.some(c => !c.especieId) || lote.muestras.some(m => !m.especieId)) {
            throw new BadRequestException('Existen capturas o muestras sin especie. Complételas antes de consolidar.');
        }
        if (lote.productos.some(p => !p.especieId || !p.productoId)) {
            throw new BadRequestException('Existen productos de la marea sin especie o sin producto. Complételos antes de consolidar.');
        }
        if (lote.lances.some(l => !l.arteId)) {
            throw new BadRequestException('Existen lances sin arte de pesca. Complételos antes de consolidar.');
        }

        // IC-CON-01: Solo sin errores pendientes
        const validacion = await this.validacionService.validarLote(loteId);
        if (validacion.resumen.totalErrores > 0) {
            throw new BadRequestException(
                `No se puede consolidar: existen ${validacion.resumen.totalErrores} error(es) pendiente(s) de corrección.`,
            );
        }

        if (validacion.resumen.advertenciasPendientes > 0 && !dto.confirmarAdvertenciasPendientes) {
            return {
                requiereConfirmacionAdvertencias: true,
                advertenciasPendientes: validacion.advertencias.filter(a => !a.aceptada),
            };
        }

        const estadoPendienteInforme = await this.prisma.estadoMarea.findUnique({
            where: { codigo: MareaEstado.PENDIENTE_DE_INFORME },
        });

        const mareaEtapaByNumero = new Map(lote.marea.etapas.map(e => [e.nroEtapa, e.id]));

        await this.prisma.$transaction(async (tx) => {
            // Limpiar datos definitivos previos si existieran (por reapertura)
            await tx.mareaDatos.deleteMany({ where: { mareaId: lote.mareaId } });

            const d = lote.mareaDatos!;
            await tx.mareaDatos.create({
                data: {
                    mareaId: lote.mareaId,
                    tipoArte: d.tipoArte,
                    tipoBuque: d.tipoBuque,
                    pesoCajonG: d.pesoCajonG,
                    observador: d.observador,
                    fechaInicio: d.fechaInicio ?? new Date(),
                    fechaFin: d.fechaFin,
                    comentarios: d.comentarios,
                    factorCapturaKgM3X100: d.factorCapturaKgM3X100,
                },
            });

            if (lote.artes.length > 0) {
                await tx.mareaArte.createMany({
                    data: lote.artes.map(a => ({ mareaId: lote.mareaId, arteId: a.arteId })),
                });
            }

            if (lote.productos.length > 0) {
                await tx.mareaProducto.createMany({
                    data: lote.productos.map(p => ({
                        id: p.id,
                        mareaId: lote.mareaId,
                        especieId: p.especieId!,
                        productoId: p.productoId!,
                        factorConversionX100: p.factorConversionX100,
                        factorBuqueX100: p.factorBuqueX100,
                        comentarios: p.comentarios,
                    })),
                });
            }

            if (lote.redes.length > 0) {
                await tx.red.createMany({
                    data: lote.redes.map(r => ({
                        id: r.id,
                        mareaId: lote.mareaId,
                        arteId: r.arteId!,
                        nombre: r.nombre,
                        mallaCopoMm: r.mallaCopoMm,
                        mallaAlasMm: r.mallaAlasMm,
                        sobrecopo: r.sobrecopo,
                        mallaSobrecopoMm: r.mallaSobrecopoMm,
                        calcetin: r.calcetin,
                        selectividad: r.selectividad,
                        relingaSuperiorX10: r.relingaSuperiorX10,
                        relingaInferiorX10: r.relingaInferiorX10,
                        distanciaAlasX10: r.distanciaAlasX10,
                        distanciaPortonesX10: r.distanciaPortonesX10,
                        aberturaVerticalX10: r.aberturaVerticalX10,
                        comentarios: r.comentarios,
                        hiloAlasX10: r.hiloAlasX10,
                        mallasAlas: r.mallasAlas,
                        mallaCuadradaMm: r.mallaCuadradaMm,
                        hiloCuadradaX10: r.hiloCuadradaX10,
                        mallasCuadrada: r.mallasCuadrada,
                        mallaCuerpoMm: r.mallaCuerpoMm,
                        hiloCuerpoX10: r.hiloCuerpoX10,
                        mallasCuerpo: r.mallasCuerpo,
                        mallaAntebolsaMm: r.mallaAntebolsaMm,
                        hiloAntebolsaX10: r.hiloAntebolsaX10,
                        mallasAntebolsa: r.mallasAntebolsa,
                        hiloCopoX10: r.hiloCopoX10,
                        mallasCopo: r.mallasCopo,
                        portonesTipo: r.portonesTipo,
                        portonesPesoKg: r.portonesPesoKg,
                        portonesAreaX10: r.portonesAreaX10,
                        tipoRed: r.tipoRed,
                        cantidadPanos: r.cantidadPanos,
                        tipoPano: r.tipoPano,
                        pesoRelingaInferiorKg: r.pesoRelingaInferiorKg,
                        proteccionRelingaInferior: r.proteccionRelingaInferior,
                        largoTotalX10: r.largoTotalX10,
                        longitudBridasX10: r.longitudBridasX10,
                        longitudPatentesX10: r.longitudPatentesX10,
                        cantidadFlotadores: r.cantidadFlotadores,
                        diametroFlotadoresMm: r.diametroFlotadoresMm,
                        flotacionKg: r.flotacionKg,
                        longitudCopoX10: r.longitudCopoX10,
                        materialCopo: r.materialCopo,
                        cantidadEstrobos: r.cantidadEstrobos,
                        distanciaEstrobosX10: r.distanciaEstrobosX10,
                        mallaCalcetinMm: r.mallaCalcetinMm,
                        parpalla: r.parpalla,
                        nombreDispositivo: r.nombreDispositivo,
                    })),
                });
            }

            if (lote.palangres.length > 0) {
                await tx.palangre.createMany({
                    data: lote.palangres.map(p => ({
                        id: p.id,
                        mareaId: lote.mareaId,
                        nombre: p.nombre,
                        modalidad: p.modalidad,
                        materialLineaMadre: p.materialLineaMadre,
                        largoTramoM: p.largoTramoM,
                        anzuelosPorTramo: p.anzuelosPorTramo,
                        largoBrazoladaMX10: p.largoBrazoladaMX10,
                        separacionBrazoladasMX10: p.separacionBrazoladasMX10,
                        tipoAnzuelo: p.tipoAnzuelo,
                        largoAnzueloMm: p.largoAnzueloMm,
                        anchoAnzueloMm: p.anchoAnzueloMm,
                        comentarios: p.comentarios,
                    })),
                });
            }

            if (lote.etapas.length > 0) {
                await tx.etapaObservada.createMany({
                    data: lote.etapas.map(e => ({
                        id: e.id,
                        mareaId: lote.mareaId,
                        mareaEtapaId: e.mareaEtapaId ?? mareaEtapaByNumero.get(e.numero) ?? null,
                        numero: e.numero,
                        fechaZarpada: e.fechaZarpada ?? new Date(),
                        fechaArribo: e.fechaArribo,
                        puertoZarpadaId: e.puertoZarpadaId,
                        puertoArriboId: e.puertoArriboId,
                        especieObjetivoId: e.especieObjetivoId,
                        capitan: e.capitan,
                        oficialPesca: e.oficialPesca,
                        oficialCubierta: e.oficialCubierta,
                        combustibleL: e.combustibleL,
                        tipoManiobra: e.tipoManiobra,
                        anioMareaBuque: e.anioMareaBuque,
                        numeroMareaBuque: e.numeroMareaBuque,
                        comentarios: e.comentarios,
                    })),
                });
            }

            if (lote.lances.length > 0) {
                await tx.lance.createMany({
                    data: lote.lances.map(l => ({
                        id: l.id,
                        etapaId: l.etapaId,
                        nroLance: l.nroLance,
                        arteId: l.arteId!,
                        presenciado: l.presenciado,
                        fecha: l.fecha ?? new Date(),
                        horaIni: l.horaIni,
                        fechaFin: l.fechaFin,
                        horaFin: l.horaFin,
                        gradosLatIni: l.gradosLatIni,
                        minutosLatIniX100: l.minutosLatIniX100,
                        gradosLonIni: l.gradosLonIni,
                        minutosLonIniX100: l.minutosLonIniX100,
                        gradosLatFin: l.gradosLatFin,
                        minutosLatFinX100: l.minutosLatFinX100,
                        gradosLonFin: l.gradosLonFin,
                        minutosLonFinX100: l.minutosLonFinX100,
                        profundidadIniX10: l.profundidadIniX10,
                        profundidadFinX10: l.profundidadFinX10,
                        rumboGrados: l.rumboGrados,
                        estadoTiempoCodigo: l.estadoTiempoCodigo,
                        estadoMarCodigo: l.estadoMarCodigo,
                        vientoDireccion: l.vientoDireccion,
                        vientoVelocidadX10: l.vientoVelocidadX10,
                        temperaturaAireX10: l.temperaturaAireX10,
                        temperaturaSuperficieX10: l.temperaturaSuperficieX10,
                        temperaturaFondoX10: l.temperaturaFondoX10,
                        presionX10: l.presionX10,
                        unidadPresion: l.unidadPresion,
                        capturaTotalG: l.capturaTotalG,
                        descarteTotalG: l.descarteTotalG,
                        comentarios: l.comentarios,
                    })),
                });
            }

            if (lote.lancesArrastre.length > 0) {
                await tx.lanceArrastre.createMany({
                    data: lote.lancesArrastre.map(a => ({
                        lanceId: a.lanceId,
                        redId: a.redId,
                        numeroRedes: a.numeroRedes,
                        velocidadX10: a.velocidadX10,
                        cableFiladoM: a.cableFiladoM,
                        aberturaVerticalX10: a.aberturaVerticalX10,
                        distanciaAlasX10: a.distanciaAlasX10,
                        distanciaPortonesX10: a.distanciaPortonesX10,
                        profundidadArteX10: a.profundidadArteX10,
                        espantapajaros: a.espantapajaros,
                    })),
                });
            }

            if (lote.lancesPalangre.length > 0) {
                await tx.lancePalangre.createMany({
                    data: lote.lancesPalangre.map(p => ({
                        lanceId: p.lanceId,
                        fechaFinFilado: p.fechaFinFilado,
                        horaFinFilado: p.horaFinFilado,
                        gradosLatFinFilado: p.gradosLatFinFilado,
                        minutosLatFinFiladoX100: p.minutosLatFinFiladoX100,
                        gradosLonFinFilado: p.gradosLonFinFilado,
                        minutosLonFinFiladoX100: p.minutosLonFinFiladoX100,
                        profundidadFinFiladoM: p.profundidadFinFiladoM,
                        fechaVirado: p.fechaVirado,
                        horaIniVirado: p.horaIniVirado,
                        gradosLatIniVirado: p.gradosLatIniVirado,
                        minutosLatIniViradoX100: p.minutosLatIniViradoX100,
                        gradosLonIniVirado: p.gradosLonIniVirado,
                        minutosLonIniViradoX100: p.minutosLonIniViradoX100,
                        profundidadIniViradoM: p.profundidadIniViradoM,
                        rumboViradoGrados: p.rumboViradoGrados,
                        palangreId: p.palangreId,
                        largoLineaMadreM: p.largoLineaMadreM,
                        tramosLineaMadre: p.tramosLineaMadre,
                        anzuelosTotal: p.anzuelosTotal,
                        anzuelosConCarnada: p.anzuelosConCarnada,
                        anzuelosSinCarnada: p.anzuelosSinCarnada,
                        carnada: p.carnada,
                    })),
                });
            }

            if (lote.capturas.length > 0) {
                await tx.captura.createMany({
                    data: lote.capturas.map(c => ({
                        id: c.id,
                        lanceId: c.lanceId,
                        numeroOrden: c.numeroOrden,
                        especieId: c.especieId!,
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                    })),
                });
            }

            if (lote.muestras.length > 0) {
                await tx.muestra.createMany({
                    data: lote.muestras.map(m => ({
                        id: m.id,
                        lanceId: m.lanceId,
                        especieId: m.especieId!,
                        numeroOrden: m.numeroOrden,
                        tipo: m.tipo,
                        origen: m.origen,
                        pesoMuestraG: m.pesoMuestraG,
                        pesoBrutoG: m.pesoBrutoG,
                        mareaProductoId: m.mareaProductoId,
                        categoria: m.categoria,
                        pesoMachosG: m.pesoMachosG,
                        pesoHembrasG: m.pesoHembrasG,
                        pesoDescartadoG: m.pesoDescartadoG,
                        ejemplaresDescartados: m.ejemplaresDescartados,
                        unidadTalla: m.unidadTalla,
                        modoMedicion: m.modoMedicion,
                        intervaloX10: m.intervaloX10,
                        discriminaSexo: m.discriminaSexo,
                        hayIndeterminados: m.hayIndeterminados,
                        conEstadio: m.conEstadio,
                        cargaPorEjemplares: m.cargaPorEjemplares,
                        ejemplaresPorKg: m.ejemplaresPorKg,
                        comentarios: m.comentarios,
                    })),
                });
            }

            if (lote.detallesTalla.length > 0) {
                await tx.muestraDetalleTalla.createMany({
                    data: lote.detallesTalla.map(dt => ({
                        id: dt.id,
                        muestraId: dt.muestraId,
                        tallaX10: dt.tallaX10,
                        machos: dt.machos,
                        hembras: dt.hembras,
                        indeterminados: dt.indeterminados,
                        langostinoMachosMaduros: dt.langostinoMachosMaduros,
                        langostinoHembrasMaduras: dt.langostinoHembrasMaduras,
                        langostinoHembrasImpregnadas: dt.langostinoHembrasImpregnadas,
                    })),
                });
            }

            if (lote.detallesEstadio.length > 0) {
                await tx.muestraDetalleEstadio.createMany({
                    data: lote.detallesEstadio.map(de => ({
                        id: de.id,
                        muestraId: de.muestraId,
                        tallaX10: de.tallaX10,
                        sexo: de.sexo,
                        estadio: de.estadio,
                        cantidad: de.cantidad,
                    })),
                });
            }

            if (lote.submuestras.length > 0) {
                await tx.submuestra.createMany({
                    data: lote.submuestras.map(s => ({
                        id: s.id,
                        muestraId: s.muestraId,
                        nroEjemplar: s.nroEjemplar,
                        sexo: s.sexo,
                        estadio: s.estadio,
                        largoTotalMm: s.largoTotalMm,
                        largoEstandarMm: s.largoEstandarMm,
                        pesoTotalGX10: s.pesoTotalGX10,
                        pesoGonadaGX10: s.pesoGonadaGX10,
                        pesoHigadoGX10: s.pesoHigadoGX10,
                        pesoEvisceradoGX10: s.pesoEvisceradoGX10,
                        replecionGastrica: s.replecionGastrica,
                        edad: s.edad,
                        comentarios: s.comentarios,
                    })),
                });
            }

            if (lote.contenidosGastricos.length > 0) {
                await tx.itemContenidoGastrico.createMany({
                    data: lote.contenidosGastricos.map(cg => ({
                        id: cg.id,
                        ejemplarId: cg.ejemplarId,
                        grupoCodigo: cg.grupoCodigo,
                        porcentajeX10: cg.porcentajeX10,
                        piezas: cg.piezas,
                        comentarios: cg.comentarios,
                    })),
                });
            }

            if (lote.producciones.length > 0) {
                await tx.produccion.createMany({
                    data: lote.producciones.map(p => ({
                        id: p.id,
                        etapaId: p.etapaId,
                        fecha: p.fecha ?? new Date(),
                        numeroOrden: p.numeroOrden,
                        mareaProductoId: p.mareaProductoId,
                        categoria: p.categoria,
                        cajas: p.cajas,
                        bolsas: p.bolsas,
                        piezas: p.piezas,
                        pesoG: p.pesoG,
                        lanceId: p.lanceId,
                        operarios: p.operarios,
                        comentarios: p.comentarios,
                    })),
                });
            }

            if (lote.remanentes.length > 0) {
                await tx.remanenteProduccion.createMany({
                    data: lote.remanentes.map(r => ({
                        id: r.id,
                        mareaId: lote.mareaId,
                        fecha: r.fecha ?? new Date(),
                        especieId: r.especieId!,
                        remanenteG: r.remanenteG,
                    })),
                });
            }

            if (lote.fichaBuque) {
                const f = lote.fichaBuque;
                await tx.fichaBuque.create({
                    data: {
                        id: f.id,
                        mareaId: lote.mareaId,
                        bandera: f.bandera,
                        puertoRegistro: f.puertoRegistro,
                        matricula: f.matricula,
                        senalDistintiva: f.senalDistintiva,
                        empresa: f.empresa,
                        numeroTripulantes: f.numeroTripulantes,
                        esloraX100: f.esloraX100,
                        mangaX100: f.mangaX100,
                        puntalX100: f.puntalX100,
                        trbX100: f.trbX100,
                        trnX100: f.trnX100,
                        motorPrincipalHp: f.motorPrincipalHp,
                        motorPrincipalMarca: f.motorPrincipalMarca,
                        auxiliaresKw: f.auxiliaresKw,
                        auxiliaresNumero: f.auxiliaresNumero,
                        auxiliaresMarca: f.auxiliaresMarca,
                        bodegaM3X10: f.bodegaM3X10,
                        bodegaTnX10: f.bodegaTnX10,
                        sistemaFrio: f.sistemaFrio,
                        sistemaFrioNumero: f.sistemaFrioNumero,
                        capacidadFrioTnDiaX10: f.capacidadFrioTnDiaX10,
                        sistemaCamaras: f.sistemaCamaras,
                        cantidadCajones: f.cantidadCajones,
                        valCondiciones: f.valCondiciones,
                        valAcceso: f.valAcceso,
                        valOficiales: f.valOficiales,
                        valTripulacion: f.valTripulacion,
                        valObservaciones: f.valObservaciones,
                    },
                });
            }

            if (lote.equiposBuque.length > 0) {
                await tx.equipoBuque.createMany({
                    data: lote.equiposBuque.map(eq => ({
                        id: eq.id,
                        mareaId: lote.mareaId,
                        tipo: eq.tipo,
                        marca: eq.marca,
                        modelo: eq.modelo,
                        cantidad: eq.cantidad,
                        observaciones: eq.observaciones,
                    })),
                });
            }

            if (lote.pozosBuque.length > 0) {
                await tx.pozoBuque.createMany({
                    data: lote.pozosBuque.map(pz => ({
                        id: pz.id,
                        mareaId: lote.mareaId,
                        geometria: pz.geometria,
                        cubicajeM3X100: pz.cubicajeM3X100,
                        toneladasX10: pz.toneladasX10,
                        cajonesTotales: pz.cajonesTotales,
                    })),
                });
                if (lote.piezasPozo.length > 0) {
                    await tx.piezaPozo.createMany({
                        data: lote.piezasPozo.map(pi => ({
                            id: pi.id,
                            pozoId: pi.pozoId,
                            orden: pi.orden,
                            nombre: pi.nombre,
                            tipoFigura: pi.tipoFigura,
                            operacion: pi.operacion,
                            largo: pi.largo,
                            ancho: pi.ancho,
                            alto: pi.alto,
                            baseA: pi.baseA,
                            baseB: pi.baseB,
                            diametroD: pi.diametroD,
                            diametroDMenor: pi.diametroDMenor,
                            desvioLargo: pi.desvioLargo,
                            desvioAncho: pi.desvioAncho,
                            posX: pi.posX,
                            posY: pi.posY,
                            posZ: pi.posZ,
                            rotX: pi.rotX,
                            rotY: pi.rotY,
                            rotZ: pi.rotZ,
                            fijada: pi.fijada,
                        })),
                    });
                }
                if (lote.cotasPozo.length > 0) {
                    await tx.cotaPozo.createMany({
                        data: lote.cotasPozo.map(c => ({
                            id: c.id,
                            pozoId: c.pozoId,
                            ax: c.ax,
                            ay: c.ay,
                            az: c.az,
                            bx: c.bx,
                            by: c.by,
                            bz: c.bz,
                            eje: c.eje,
                        })),
                    });
                }
                if (lote.croquisPozo.length > 0) {
                    await tx.croquisPozo.createMany({
                        data: lote.croquisPozo.map(cr => ({
                            id: cr.id,
                            pozoId: cr.pozoId,
                            nombre: cr.nombre,
                            tipo: cr.tipo,
                            datos: cr.datos,
                        })),
                    });
                }
            }

            if (lote.cajonesBuque.length > 0) {
                await tx.cajonBuque.createMany({
                    data: lote.cajonesBuque.map(cj => ({
                        id: cj.id,
                        mareaId: lote.mareaId,
                        nombre: cj.nombre,
                        cubicajeM3X10000: cj.cubicajeM3X10000,
                        pesoKgX10: cj.pesoKgX10,
                    })),
                });
            }

            if (lote.notasBitacora.length > 0) {
                await tx.notaBitacora.createMany({
                    data: lote.notasBitacora.map(n => ({
                        id: n.id,
                        mareaId: lote.mareaId,
                        fecha: n.fecha ?? new Date(),
                        texto: n.texto,
                    })),
                });
            }

            if (lote.informeMarea) {
                const inf = lote.informeMarea;
                await tx.informeMarea.create({
                    data: {
                        id: inf.id,
                        mareaId: lote.mareaId,
                        descripcionArtes: inf.descripcionArtes,
                        operatoria: inf.operatoria,
                        tratamientoCaptura: inf.tratamientoCaptura,
                        origenDatos: inf.origenDatos,
                        metodologiaEstimacion: inf.metodologiaEstimacion,
                        metodologiaMuestreo: inf.metodologiaMuestreo,
                        planta: inf.planta,
                        comentariosFinales: inf.comentariosFinales,
                    },
                });
            }

            await tx.loteImportacion.update({
                where: { id: loteId },
                data: {
                    estado: LoteEstado.CONSOLIDADO,
                    consolidadoPorId: usuarioId,
                    fechaConsolidacion: new Date(),
                    usuarioBloqueoId: null,
                    fechaBloqueo: null,
                },
            });

            const codActual = lote.marea.estadoActual.codigo;
            if (
                estadoPendienteInforme &&
                (codActual === MareaEstado.EN_CORRECCION ||
                    codActual === MareaEstado.ENTREGADA_RECIBIDA ||
                    codActual === MareaEstado.VERIFICACION_INICIAL)
            ) {
                await tx.marea.update({
                    where: { id: lote.mareaId },
                    data: { estadoActualId: estadoPendienteInforme.id },
                });
                await tx.mareaMovimiento.create({
                    data: {
                        mareaId: lote.mareaId,
                        fechaHora: new Date(),
                        tipoEvento: 'FINALIZAR_CORRECCION',
                        usuarioId,
                        estadoDesdeId: lote.marea.estadoActualId,
                        estadoHastaId: estadoPendienteInforme.id,
                        detalle: 'Datos validados y consolidados a tablas definitivas.',
                    },
                });
            }
        });

        return { ok: true };
    }

    async reabrirCorreccion(loteId: string, motivo: string, usuarioId: string) {
        const lote = await this.prisma.loteImportacion.findUnique({
            where: { id: loteId },
            include: { marea: { include: { estadoActual: true } } },
        });
        if (!lote) throw new NotFoundException('No se encontró el lote.');
        if (lote.estado !== LoteEstado.CONSOLIDADO) {
            throw new ConflictException('Solo puede reabrirse un lote que ya fue consolidado.');
        }

        const estadoCorreccion = await this.prisma.estadoMarea.findUnique({
            where: { codigo: MareaEstado.EN_CORRECCION },
        });

        await this.prisma.$transaction(async (tx) => {
            await tx.loteImportacion.update({
                where: { id: loteId },
                data: {
                    estado: LoteEstado.EN_CORRECCION,
                    motivoReapertura: motivo,
                    usuarioBloqueoId: usuarioId,
                    fechaBloqueo: new Date(),
                },
            });

            if (estadoCorreccion && lote.marea.estadoActual.codigo !== MareaEstado.EN_CORRECCION) {
                await tx.marea.update({
                    where: { id: lote.mareaId },
                    data: { estadoActualId: estadoCorreccion.id },
                });
                await tx.mareaMovimiento.create({
                    data: {
                        mareaId: lote.mareaId,
                        fechaHora: new Date(),
                        tipoEvento: 'REABRIR_CORRECCION',
                        usuarioId,
                        estadoDesdeId: lote.marea.estadoActualId,
                        estadoHastaId: estadoCorreccion.id,
                        detalle: `Reapertura de corrección: ${motivo}`,
                    },
                });
            }
        });

        return { ok: true };
    }

    /**
     * IC-CON-04: Exporta los datos consolidados de SIGMA en el formato oficial `obs2027.marea` v1.
     */
    async exportarMareaJson(mareaId: string) {
        const marea = await this.prisma.marea.findUnique({
            where: { id: mareaId },
            include: {
                buque: true,
                datos: {
                    include: {
                        artes_marea: { include: { arte: true } },
                        mareaProducto_marea: { include: { especie: true, producto: true } },
                        red_marea: { include: { arte: true } },
                        palangre_marea: true,
                        etapaObservada_marea: {
                            orderBy: { numero: 'asc' },
                            include: {
                                puertoZarpada: true,
                                puertoArribo: true,
                                especieObjetivo: true,
                                lance_etapa: {
                                    orderBy: { nroLance: 'asc' },
                                    include: {
                                        arte: true,
                                        lanceArrastre_lance: true,
                                        lancePalangre_lance: true,
                                        captura_lance: { orderBy: { numeroOrden: 'asc' }, include: { especie: true } },
                                        muestra_lance: {
                                            orderBy: { numeroOrden: 'asc' },
                                            include: {
                                                especie: true,
                                                muestraDetalleTalla_muestra: { orderBy: { tallaX10: 'asc' } },
                                                muestraDetalleEstadio_muestra: true,
                                                submuestra_muestra: {
                                                    orderBy: { nroEjemplar: 'asc' },
                                                    include: { itemContenidoGastrico_ejemplar: true },
                                                },
                                            },
                                        },
                                    },
                                },
                                produccion_etapa: { orderBy: [{ fecha: 'asc' }, { numeroOrden: 'asc' }] },
                            },
                        },
                        remanenteProduccion_marea: { orderBy: { fecha: 'asc' }, include: { especie: true } },
                        fichaBuque_marea: true,
                        equipoBuque_marea: true,
                        pozoBuque_marea: {
                            include: {
                                piezaPozo_pozo: { orderBy: { orden: 'asc' } },
                                cotaPozo_pozo: true,
                                croquisPozo_pozo: true,
                            },
                        },
                        cajonBuque_marea: true,
                        notaBitacora_marea: { orderBy: { fecha: 'asc' } },
                        informeMarea_marea: true,
                    },
                },
            },
        });

        if (!marea || !marea.datos) {
            throw new NotFoundException('La marea no posee datos consolidados para exportar.');
        }

        const d = marea.datos;
        const especiesMap = new Map<string, any>();
        const puertosMap = new Map<string, any>();
        const artesMap = new Map<string, any>();
        const productosMap = new Map<string, any>();

        const addEspecie = (e: any) => {
            if (e && !especiesMap.has(e.id)) {
                especiesMap.set(e.id, {
                    id: e.id,
                    codigoInidep: e.codigoInidep ?? e.codigo,
                    codigoFao: null,
                    nombreCientifico: e.nombreCientifico,
                    nombreVulgar: e.nombreVulgar,
                    frecuente: false,
                });
            }
        };
        const addPuerto = (p: any) => {
            if (p && !puertosMap.has(p.id)) {
                puertosMap.set(p.id, {
                    id: p.id,
                    nombre: p.nombre,
                    codigo: p.codigoInterno ?? null,
                    codigoExterno: p.codigoExterno ?? null,
                    gradosLat: null,
                    minutosLatX100: null,
                    gradosLon: null,
                    minutosLonX100: null,
                    esLocal: p.esLocal,
                    activo: p.activo,
                    orden: p.orden ?? 0,
                });
            }
        };
        const addArte = (a: any) => {
            if (a && !artesMap.has(a.id)) {
                artesMap.set(a.id, {
                    id: a.id,
                    nombre: a.nombre,
                    tipo: d.tipoArte,
                });
            }
        };
        const addProducto = (p: any) => {
            if (p && !productosMap.has(p.id)) {
                productosMap.set(p.id, {
                    id: p.id,
                    codigo: p.codigo,
                    descripcion: p.descripcion,
                    orden: p.orden,
                    activo: p.activo,
                });
            }
        };

        d.artes_marea.forEach(ma => addArte(ma.arte));
        d.mareaProducto_marea.forEach(mp => {
            addEspecie(mp.especie);
            addProducto(mp.producto);
        });
        d.remanenteProduccion_marea.forEach(r => addEspecie(r.especie));

        const etapasJson = d.etapaObservada_marea.map(et => {
            addPuerto(et.puertoZarpada);
            addPuerto(et.puertoArribo);
            addEspecie(et.especieObjetivo);

            const lancesJson = et.lance_etapa.map(l => {
                addArte(l.arte);
                l.captura_lance.forEach(c => addEspecie(c.especie));
                l.muestra_lance.forEach(m => addEspecie(m.especie));

                const calc = calcularCapturas(
                    l.captura_lance.map(c => ({
                        especieId: c.especieId,
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                    })),
                    l.capturaTotalG,
                );

                return {
                    id: l.id,
                    nroLance: l.nroLance,
                    arteId: l.arteId,
                    presenciado: l.presenciado,
                    fecha: fmtFecha(l.fecha),
                    horaIni: l.horaIni,
                    fechaFin: fmtFecha(l.fechaFin),
                    horaFin: l.horaFin,
                    gradosLatIni: l.gradosLatIni,
                    minutosLatIniX100: l.minutosLatIniX100,
                    gradosLonIni: l.gradosLonIni,
                    minutosLonIniX100: l.minutosLonIniX100,
                    gradosLatFin: l.gradosLatFin,
                    minutosLatFinX100: l.minutosLatFinX100,
                    gradosLonFin: l.gradosLonFin,
                    minutosLonFinX100: l.minutosLonFinX100,
                    profundidadIniX10: l.profundidadIniX10,
                    profundidadFinX10: l.profundidadFinX10,
                    rumboGrados: l.rumboGrados,
                    estadoTiempoCodigo: l.estadoTiempoCodigo,
                    estadoMarCodigo: l.estadoMarCodigo,
                    vientoDireccion: l.vientoDireccion,
                    vientoVelocidadX10: l.vientoVelocidadX10,
                    temperaturaAireX10: l.temperaturaAireX10,
                    temperaturaSuperficieX10: l.temperaturaSuperficieX10,
                    temperaturaFondoX10: l.temperaturaFondoX10,
                    presionX10: l.presionX10,
                    unidadPresion: l.unidadPresion,
                    capturaTotalG: l.capturaTotalG,
                    descarteTotalG: l.descarteTotalG,
                    comentarios: l.comentarios,
                    arrastre: l.lanceArrastre_lance
                        ? {
                              redId: l.lanceArrastre_lance.redId,
                              numeroRedes: l.lanceArrastre_lance.numeroRedes,
                              velocidadX10: l.lanceArrastre_lance.velocidadX10,
                              cableFiladoM: l.lanceArrastre_lance.cableFiladoM,
                              aberturaVerticalX10: l.lanceArrastre_lance.aberturaVerticalX10,
                              distanciaAlasX10: l.lanceArrastre_lance.distanciaAlasX10,
                              distanciaPortonesX10: l.lanceArrastre_lance.distanciaPortonesX10,
                              profundidadArteX10: l.lanceArrastre_lance.profundidadArteX10,
                              espantapajaros: l.lanceArrastre_lance.espantapajaros,
                          }
                        : null,
                    palangre: l.lancePalangre_lance
                        ? {
                              fechaFinFilado: fmtFecha(l.lancePalangre_lance.fechaFinFilado),
                              horaFinFilado: l.lancePalangre_lance.horaFinFilado,
                              gradosLatFinFilado: l.lancePalangre_lance.gradosLatFinFilado,
                              minutosLatFinFiladoX100: l.lancePalangre_lance.minutosLatFinFiladoX100,
                              gradosLonFinFilado: l.lancePalangre_lance.gradosLonFinFilado,
                              minutosLonFinFiladoX100: l.lancePalangre_lance.minutosLonFinFiladoX100,
                              profundidadFinFiladoM: l.lancePalangre_lance.profundidadFinFiladoM,
                              fechaVirado: fmtFecha(l.lancePalangre_lance.fechaVirado),
                              horaIniVirado: l.lancePalangre_lance.horaIniVirado,
                              gradosLatIniVirado: l.lancePalangre_lance.gradosLatIniVirado,
                              minutosLatIniViradoX100: l.lancePalangre_lance.minutosLatIniViradoX100,
                              gradosLonIniVirado: l.lancePalangre_lance.gradosLonIniVirado,
                              minutosLonIniViradoX100: l.lancePalangre_lance.minutosLonIniViradoX100,
                              profundidadIniViradoM: l.lancePalangre_lance.profundidadIniViradoM,
                              rumboViradoGrados: l.lancePalangre_lance.rumboViradoGrados,
                              palangreId: l.lancePalangre_lance.palangreId,
                              largoLineaMadreM: l.lancePalangre_lance.largoLineaMadreM,
                              tramosLineaMadre: l.lancePalangre_lance.tramosLineaMadre,
                              anzuelosTotal: l.lancePalangre_lance.anzuelosTotal,
                              anzuelosConCarnada: l.lancePalangre_lance.anzuelosConCarnada,
                              anzuelosSinCarnada: l.lancePalangre_lance.anzuelosSinCarnada,
                              carnada: l.lancePalangre_lance.carnada,
                          }
                        : null,
                    capturas: l.captura_lance.map((c, idx) => ({
                        id: c.id,
                        numeroOrden: c.numeroOrden,
                        especieId: c.especieId,
                        tipoDatoCaptura: c.tipoDatoCaptura,
                        datoCapturaX100: c.datoCapturaX100,
                        tipoDatoDescarte: c.tipoDatoDescarte,
                        datoDescarteX100: c.datoDescarteX100,
                        piezas: c.piezas,
                        calculado: {
                            capturaG: calc.items[idx]?.capturaG ?? null,
                            descarteG: calc.items[idx]?.descarteG ?? null,
                        },
                    })),
                    muestras: l.muestra_lance.map(m => ({
                        id: m.id,
                        especieId: m.especieId,
                        numeroOrden: m.numeroOrden,
                        tipo: m.tipo,
                        origen: m.origen,
                        pesoMuestraG: m.pesoMuestraG,
                        pesoBrutoG: m.pesoBrutoG,
                        mareaProductoId: m.mareaProductoId,
                        categoria: m.categoria,
                        pesoMachosG: m.pesoMachosG,
                        pesoHembrasG: m.pesoHembrasG,
                        pesoDescartadoG: m.pesoDescartadoG,
                        ejemplaresDescartados: m.ejemplaresDescartados,
                        unidadTalla: m.unidadTalla,
                        modoMedicion: m.modoMedicion,
                        intervaloX10: m.intervaloX10,
                        discriminaSexo: m.discriminaSexo,
                        hayIndeterminados: m.hayIndeterminados,
                        conEstadio: m.conEstadio,
                        cargaPorEjemplares: m.cargaPorEjemplares,
                        ejemplaresPorKg: m.ejemplaresPorKg,
                        comentarios: m.comentarios,
                        frecuencias: m.muestraDetalleTalla_muestra.map(f => ({
                            id: f.id,
                            tallaX10: f.tallaX10,
                            machos: f.machos,
                            hembras: f.hembras,
                            indeterminados: f.indeterminados,
                            langostinoMachosMaduros: f.langostinoMachosMaduros,
                            langostinoHembrasMaduras: f.langostinoHembrasMaduras,
                            langostinoHembrasImpregnadas: f.langostinoHembrasImpregnadas,
                        })),
                        frecuenciasEstadio: m.muestraDetalleEstadio_muestra.map(fe => ({
                            id: fe.id,
                            tallaX10: fe.tallaX10,
                            sexo: fe.sexo,
                            estadio: fe.estadio,
                            cantidad: fe.cantidad,
                        })),
                        ejemplares: m.submuestra_muestra.map(ej => ({
                            id: ej.id,
                            nroEjemplar: ej.nroEjemplar,
                            sexo: ej.sexo,
                            estadio: ej.estadio,
                            largoTotalMm: ej.largoTotalMm,
                            largoEstandarMm: ej.largoEstandarMm,
                            pesoTotalGX10: ej.pesoTotalGX10,
                            pesoGonadaGX10: ej.pesoGonadaGX10,
                            pesoHigadoGX10: ej.pesoHigadoGX10,
                            pesoEvisceradoGX10: ej.pesoEvisceradoGX10,
                            replecionGastrica: ej.replecionGastrica,
                            edad: ej.edad,
                            comentarios: ej.comentarios,
                            contenidoGastrico: ej.itemContenidoGastrico_ejemplar.map(cg => ({
                                id: cg.id,
                                grupoCodigo: cg.grupoCodigo,
                                porcentajeX10: cg.porcentajeX10,
                                piezas: cg.piezas,
                                comentarios: cg.comentarios,
                            })),
                        })),
                    })),
                };
            });

            return {
                id: et.id,
                numero: et.numero,
                fechaZarpada: fmtFecha(et.fechaZarpada),
                fechaArribo: fmtFecha(et.fechaArribo),
                puertoZarpadaId: et.puertoZarpadaId,
                puertoArriboId: et.puertoArriboId,
                especieObjetivoId: et.especieObjetivoId,
                capitan: et.capitan,
                oficialPesca: et.oficialPesca,
                oficialCubierta: et.oficialCubierta,
                combustibleL: et.combustibleL,
                tipoManiobra: et.tipoManiobra,
                anioMareaBuque: et.anioMareaBuque,
                numeroMareaBuque: et.numeroMareaBuque,
                comentarios: et.comentarios,
                lances: lancesJson,
                produccion: et.produccion_etapa.map(p => ({
                    id: p.id,
                    fecha: fmtFecha(p.fecha),
                    numeroOrden: p.numeroOrden,
                    mareaProductoId: p.mareaProductoId,
                    categoria: p.categoria,
                    cajas: p.cajas,
                    bolsas: p.bolsas,
                    piezas: p.piezas,
                    pesoG: p.pesoG,
                    lanceId: p.lanceId,
                    operarios: p.operarios,
                    comentarios: p.comentarios,
                })),
            };
        });

        const codigosEspecie = Array.from(especiesMap.values()).map(e => e.codigoInidep).filter(Boolean);
        const relacionesLP = codigosEspecie.length > 0
            ? await this.prisma.relacionLargoPeso.findMany({ where: { codigoEspecie: { in: codigosEspecie } } })
            : [];

        return {
            formato: 'obs2027.marea',
            version: 1,
            generado: new Date().toISOString(),
            aplicacion: { nombre: 'SIGMA', version: '1.0.0' },
            catalogos: {
                buques: [
                    {
                        id: marea.buque.id,
                        nombre: marea.buque.nombreBuque,
                        matricula: marea.buque.matricula,
                        idRadial: null,
                        mmsi: marea.buque.mmsi,
                        tipo: marea.buque.tipo,
                        esloraX100: marea.buque.esloraM ? Math.round(Number(marea.buque.esloraM) * 100) : null,
                        potencia: marea.buque.potenciaHp,
                        activo: marea.buque.activo,
                    },
                ],
                especies: Array.from(especiesMap.values()),
                relacionesLargoPeso: relacionesLP,
                puertos: Array.from(puertosMap.values()),
                artes: Array.from(artesMap.values()),
                productos: Array.from(productosMap.values()),
            },
            marea: {
                id: marea.id,
                anioInidep: marea.anioMarea,
                numeroInidep: marea.nroMarea,
                buqueId: marea.buqueId,
                tipoArte: d.tipoArte,
                tipoBuque: d.tipoBuque,
                pesoCajonG: d.pesoCajonG,
                observador: d.observador,
                fechaInicio: fmtFecha(d.fechaInicio),
                fechaFin: fmtFecha(d.fechaFin),
                comentarios: d.comentarios,
                factorCapturaKgM3X100: d.factorCapturaKgM3X100,
                artes: d.artes_marea.map(a => a.arteId),
                productos: d.mareaProducto_marea.map(mp => ({
                    id: mp.id,
                    especieId: mp.especieId,
                    productoId: mp.productoId,
                    factorConversionX100: mp.factorConversionX100,
                    factorBuqueX100: mp.factorBuqueX100,
                    comentarios: mp.comentarios,
                })),
                redes: d.red_marea.map(({ mareaId: _m, arte: _a, ...rest }) => rest),
                palangres: d.palangre_marea.map(({ mareaId: _m, ...rest }) => rest),
                etapas: etapasJson,
                remanentes: d.remanenteProduccion_marea.map(r => ({
                    id: r.id,
                    fecha: fmtFecha(r.fecha),
                    especieId: r.especieId,
                    remanenteG: r.remanenteG,
                })),
                ficha: d.fichaBuque_marea
                    ? (({ mareaId: _m, ...rest }) => rest)(d.fichaBuque_marea)
                    : null,
                equipos: d.equipoBuque_marea.map(({ mareaId: _m, ...rest }) => rest),
                pozos: d.pozoBuque_marea.map(pz => ({
                    id: pz.id,
                    geometria: pz.geometria,
                    cubicajeM3X100: pz.cubicajeM3X100,
                    toneladasX10: pz.toneladasX10,
                    cajonesTotales: pz.cajonesTotales,
                    piezas: pz.piezaPozo_pozo.map(({ pozoId: _p, ...rest }) => rest),
                    cotas: pz.cotaPozo_pozo.map(({ pozoId: _p, ...rest }) => rest),
                    croquis: pz.croquisPozo_pozo
                        ? {
                              id: pz.croquisPozo_pozo.id,
                              nombre: pz.croquisPozo_pozo.nombre,
                              tipo: pz.croquisPozo_pozo.tipo,
                              datos: Buffer.from(pz.croquisPozo_pozo.datos).toString('base64'),
                          }
                        : null,
                })),
                cajones: d.cajonBuque_marea.map(({ mareaId: _m, ...rest }) => rest),
                informe: d.informeMarea_marea
                    ? (({ mareaId: _m, ...rest }) => rest)(d.informeMarea_marea)
                    : null,
                bitacora: d.notaBitacora_marea.map(n => ({
                    id: n.id,
                    fecha: fmtFecha(n.fecha),
                    texto: n.texto,
                })),
            },
        };
    }
}
