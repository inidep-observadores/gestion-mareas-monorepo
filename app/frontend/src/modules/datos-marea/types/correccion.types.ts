export type TabCorreccionId =
    | 'validacion'
    | 'marea'
    | 'lances'
    | 'muestras'
    | 'produccion'
    | 'buque'
    | 'acciones';

export interface HallazgoUbicado {
    codigo: string;
    nivel: 'error' | 'advertencia';
    modulo: TabCorreccionId;
    mensaje: string;
    tabla: string;
    registroId?: string;
    lanceId?: string;
    nroLance?: number;
    muestraId?: string;
    especieNombre?: string;
    etiqueta?: string;
    fecha?: string;
    campo?: string;
    aceptada?: boolean;
    comentarioAceptacion?: string;
}

/**
 * Extrae YYYY-MM-DD de manera segura sin desfase de zona horaria,
 * tanto desde Prisma `@db.Date` ('2026-06-23T00:00:00.000Z') como desde DatePicker ISO local.
 */
export function fmtFecha(val: string | Date | null | undefined): string {
    if (!val) return '';
    if (typeof val === 'string') {
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
        if (val.endsWith('T00:00:00.000Z')) return val.slice(0, 10);
        const d = new Date(val);
        if (!Number.isNaN(d.getTime())) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        return val.slice(0, 10);
    }
    return val.toISOString().slice(0, 10);
}

/** Formato visual DD/MM/YYYY para tablas y listados */
export function fmtFechaUI(val: string | Date | null | undefined): string {
    const ymd = fmtFecha(val);
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '—';
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
}

export function fmtHora(min: number | null | undefined): string {
    if (min === null || min === undefined || Number.isNaN(min)) return '';
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseHora(hhmm: string): number | null {
    if (!hhmm || !hhmm.includes(':')) return null;
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
}

export function fmtKg(gramos: number | null | undefined): string {
    if (gramos === null || gramos === undefined) return '—';
    return (gramos / 1000).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function diezMilesimasAGradosMin(dm: number | null | undefined): string {
    if (dm === null || dm === undefined) return '—';
    const abs = Math.abs(dm);
    const g = Math.floor(abs / 10000);
    const min = ((abs % 10000) / 100).toFixed(2);
    return `${g}° ${min}'`;
}

/** Número de un campo del formulario llevado a la escala en que se guarda. Un campo vacío es nulo, no cero. */
export function aEscala(valor: unknown, escala: number): number | null {
    return typeof valor === 'number' && Number.isFinite(valor) ? Math.round(valor * escala) : null;
}
