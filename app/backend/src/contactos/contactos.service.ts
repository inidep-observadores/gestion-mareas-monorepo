import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { SearchContactosDto } from './dto/search-contactos.dto';
import {
  BuqueDetalleResponse,
  BuqueHistoricoRaw,
  BuqueListItem,
  ContactoDetalleResponse,
  ContactoHistoricoRaw,
  ContactoListItem,
  ContactosDatasetRaw,
  ContactosListItem,
  ContactosMetadataResponse,
  ContactosViewType,
  DesignacionDetalleResponse,
  DesignacionHistoricaRaw,
  DesignacionListItem,
  RelatedRef,
  SearchContactosResponse,
} from './interfaces/contactos-data.interface';

interface QueryToken {
  field: string | null;
  val: string;
}

type FieldMap = Record<string, string[]>;

const CONTACTO_FIELDS: FieldMap = {
  contacto: ['nombre', 'nombres', 'rol', 'email'],
  nombre: ['nombre', 'nombres', 'rol'],
  email: ['email', 'alias', 'dominio'],
  empresa: ['entidad', 'empresasPadron'],
  armador: ['entidad', 'empresasPadron'],
  agencia: ['entidad'],
  entidad: ['entidad', 'empresasPadron'],
  tipo: ['tipo'],
  rol: ['rol'],
  buque: ['buques'],
  obs: ['obsInformados'],
  observador: ['obsInformados'],
  tel: ['telefonos'],
  telefono: ['telefonos'],
  dominio: ['dominio'],
  asunto: ['asuntos'],
  nota: ['notas'],
  saludo: ['saludo'],
  confianza: ['confianza'],
};

const BUQUE_FIELDS: FieldMap = {
  buque: ['buque'],
  matricula: ['matricula'],
  empresa: ['empresa', 'propietarios', 'orgsCorreos'],
  armador: ['empresa', 'propietarios'],
  agencia: ['agencia', 'orgsCorreos'],
  contacto: ['emailsCorreos', 'emailsPadron', 'orgsCorreos'],
  email: ['emailsCorreos', 'emailsPadron'],
  tipo: ['tipo'],
  localidad: ['localidad'],
  puerto: ['localidad'],
  obs: ['observadores'],
  observador: ['observadores'],
  tel: ['telefonos'],
  telefono: ['telefonos'],
  fuente: ['fuente'],
  nota: ['observacion', 'coincide'],
};

const DESIGNACION_FIELDS: FieldMap = {
  buque: ['buque'],
  obs: ['observador'],
  observador: ['observador'],
  contacto: ['para', 'cc'],
  email: ['para', 'cc'],
  asunto: ['asunto'],
  fecha: ['fecha'],
  agencia: ['para', 'cc'],
  empresa: ['para', 'cc'],
};

const FIELD_LABELS: Record<string, string> = {
  nombre: 'Nombre',
  nombres: 'Variantes',
  email: 'Email',
  tipo: 'Tipo',
  entidad: 'Entidad',
  rol: 'Rol',
  buques: 'Buques',
  buque: 'Buque',
  matricula: 'Matrícula',
  empresa: 'Armador',
  propietarios: 'Propietario',
  agencia: 'Agencia',
  orgsCorreos: 'Org. correo',
  emailsCorreos: 'Email correo',
  emailsPadron: 'Email padrón',
  telefonos: 'Teléfono',
  obsInformados: 'Observador',
  observadores: 'Observador',
  observador: 'Observador',
  asuntos: 'Asunto',
  asunto: 'Asunto',
  notas: 'Notas',
  observacion: 'Observación',
  para: 'Para',
  cc: 'CC',
  empresasPadron: 'Armador padrón',
  localidad: 'Puerto',
  fuente: 'Fuente',
  coincide: 'Coincidencia',
  alias: 'Alias',
  dominio: 'Dominio',
  saludo: 'Saludo',
  confianza: 'Confianza',
  fecha: 'Fecha',
};

const SORTS_BY_VIEW: Record<ContactosViewType, string[]> = {
  contactos: ['Más correos', 'Último envío', 'Nombre A-Z'],
  buques: ['Más mencionados', 'Nombre A-Z', 'Última mención'],
  designaciones: ['Más recientes', 'Buque A-Z', 'Observador A-Z'],
};

@Injectable()
export class ContactosService implements OnModuleInit {
  private dataset: ContactosDatasetRaw | null = null;
  private contactos: ContactoHistoricoRaw[] = [];
  private buques: Array<BuqueHistoricoRaw & { id: string }> = [];
  private designaciones: Array<DesignacionHistoricaRaw & { id: string }> = [];

  private contactoById = new Map<string, ContactoHistoricoRaw>();
  private contactoByEmail = new Map<string, ContactoHistoricoRaw>();
  private contactoByNormName = new Map<string, ContactoHistoricoRaw>();
  private buqueById = new Map<string, BuqueHistoricoRaw & { id: string }>();
  private buqueByNormName = new Map<string, BuqueHistoricoRaw & { id: string }>();
  private designacionById = new Map<string, DesignacionHistoricaRaw & { id: string }>();

  onModuleInit(): void {
    this.ensureLoaded();
  }

  private ensureLoaded(): void {
    if (this.dataset) {
      return;
    }

    const filePath = this.resolveDataFilePath();
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as ContactosDatasetRaw;

    this.dataset = parsed;
    this.contactos = parsed.contactos ?? [];
    this.buques = (parsed.buques ?? []).map((b, idx) => ({
      ...b,
      id: b.id || `b-${idx + 1}`,
    }));
    this.designaciones = (parsed.designaciones ?? []).map((d, idx) => ({
      ...d,
      id: d.id || `d-${idx + 1}`,
    }));

    this.contactoById.clear();
    this.contactoByEmail.clear();
    this.contactoByNormName.clear();
    for (const c of this.contactos) {
      const normalizedContacto: ContactoHistoricoRaw = {
        ...c,
        id: String(c.id),
      };
      this.contactoById.set(normalizedContacto.id, normalizedContacto);
      if (normalizedContacto.email) {
        this.contactoByEmail.set(this.norm(normalizedContacto.email), normalizedContacto);
      }
      if (normalizedContacto.nombre) {
        const key = this.norm(normalizedContacto.nombre);
        if (key && !this.contactoByNormName.has(key)) {
          this.contactoByNormName.set(key, normalizedContacto);
        }
      }
      if (normalizedContacto.nombres) {
        for (const aliasName of normalizedContacto.nombres.split(/[;|]/)) {
          const key = this.norm(aliasName.trim());
          if (key && !this.contactoByNormName.has(key)) {
            this.contactoByNormName.set(key, normalizedContacto);
          }
        }
      }
    }

    this.buqueById.clear();
    this.buqueByNormName.clear();
    for (const b of this.buques) {
      this.buqueById.set(b.id, b);
      if (b.buque) {
        this.buqueByNormName.set(this.norm(b.buque), b);
      }
    }

    this.designacionById.clear();
    for (const d of this.designaciones) {
      this.designacionById.set(d.id, d);
    }
  }

  private resolveDataFilePath(): string {
    const candidates = [
      path.join(__dirname, 'data', 'contactos-historicos.json'),
      path.join(process.cwd(), 'src', 'contactos', 'data', 'contactos-historicos.json'),
      path.join(process.cwd(), 'dist', 'contactos', 'data', 'contactos-historicos.json'),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    throw new Error(
      `No se encontró el archivo de datos históricos de contactos en las rutas esperadas.`,
    );
  }

  private norm(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    const text = Array.isArray(value) ? value.join(' ') : String(value);
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  private parseQuery(q?: string): QueryToken[] {
    if (!q || !q.trim()) {
      return [];
    }
    const tokens: QueryToken[] = [];
    const regex = /(\w+):("([^"]+)"|\S+)|"([^"]+)"|(\S+)/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(q)) !== null) {
      if (match[1]) {
        tokens.push({
          field: match[1].toLowerCase(),
          val: this.norm(match[3] ?? match[2]),
        });
      } else {
        tokens.push({
          field: null,
          val: this.norm(match[4] ?? match[5]),
        });
      }
    }

    return tokens.filter((t) => t.val.length > 0);
  }

  private getFieldValues(
    record: Record<string, unknown>,
    keys: string[],
  ): string {
    return keys.map((k) => this.norm(record[k])).join(' ');
  }

  private matches(
    record: Record<string, unknown>,
    tokens: QueryToken[],
    fieldMap: FieldMap,
    allKeys: string[],
  ): boolean {
    if (tokens.length === 0) {
      return true;
    }

    for (const token of tokens) {
      if (token.field) {
        const mappedKeys = fieldMap[token.field] ?? [token.field];
        const haystack = this.getFieldValues(record, mappedKeys);
        if (!haystack.includes(token.val)) {
          return false;
        }
      } else {
        const haystack = this.getFieldValues(record, allKeys);
        if (!haystack.includes(token.val)) {
          return false;
        }
      }
    }

    return true;
  }

  private whereMatched(
    record: Record<string, unknown>,
    tokens: QueryToken[],
    allKeys: string[],
  ): string[] {
    const freeTokens = tokens.filter((t) => !t.field && t.val);
    if (freeTokens.length === 0) {
      return [];
    }

    const hits: string[] = [];
    for (const key of allKeys) {
      const value = this.norm(record[key]);
      if (!value) {
        continue;
      }
      if (freeTokens.some((t) => value.includes(t.val))) {
        const label = FIELD_LABELS[key] ?? key;
        if (!hits.includes(label)) {
          hits.push(label);
        }
      }
    }

    return hits.slice(0, 4);
  }

  private uniqueSorted(values: Array<string | undefined | null>, desc = false): string[] {
    const set = new Set<string>();
    for (const v of values) {
      const trimmed = (v ?? '').trim();
      if (trimmed) {
        set.add(trimmed);
      }
    }
    const arr = Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
    return desc ? arr.reverse() : arr;
  }

  getMetadata(): ContactosMetadataResponse {
    this.ensureLoaded();

    return {
      generado: this.dataset?.generado ?? '',
      fuente: this.dataset?.fuente ?? '',
      counts: {
        contactos: this.contactos.length,
        buques: this.buques.length,
        designaciones: this.designaciones.length,
      },
      filters: {
        tipos: this.uniqueSorted(this.contactos.map((c) => c.tipo)),
        confianzas: this.uniqueSorted(this.contactos.map((c) => c.confianza)),
        tiposDominio: this.uniqueSorted(this.contactos.map((c) => c.tipoDominio)),
        buqueTipos: this.uniqueSorted(this.buques.map((b) => b.tipo)),
        localidades: this.uniqueSorted(this.buques.map((b) => b.localidad)),
        fuentes: this.uniqueSorted(this.buques.map((b) => b.fuente)),
        anios: this.uniqueSorted(
          this.designaciones.map((d) => String(d.fecha ?? '').slice(0, 4)),
          true,
        ),
      },
      sorts: SORTS_BY_VIEW,
    };
  }

  search(dto: SearchContactosDto): SearchContactosResponse {
    this.ensureLoaded();

    const tokens = this.parseQuery(dto.q);
    const page = dto.page ?? 1;
    const limit = Math.min(Math.max(dto.limit ?? 60, 1), 80);

    const contactosAllKeys = [
      'nombre',
      'nombres',
      'email',
      'tipo',
      'entidad',
      'rol',
      'buques',
      'obsInformados',
      'telefonos',
      'asuntos',
      'notas',
      'empresasPadron',
      'alias',
    ];
    const buquesAllKeys = [
      'buque',
      'matricula',
      'empresa',
      'propietarios',
      'agencia',
      'orgsCorreos',
      'emailsCorreos',
      'emailsPadron',
      'telefonos',
      'observadores',
      'tipo',
      'localidad',
      'observacion',
    ];
    const desigAllKeys = ['buque', 'observador', 'para', 'cc', 'asunto', 'fecha'];

    const contactosByQuery = this.contactos.filter((r) =>
      this.matches(r as unknown as Record<string, unknown>, tokens, CONTACTO_FIELDS, contactosAllKeys),
    );
    const buquesByQuery = this.buques.filter((r) =>
      this.matches(r as unknown as Record<string, unknown>, tokens, BUQUE_FIELDS, buquesAllKeys),
    );
    const desigByQuery = this.designaciones.filter((r) =>
      this.matches(r as unknown as Record<string, unknown>, tokens, DESIGNACION_FIELDS, desigAllKeys),
    );

    const counts = {
      contactos: contactosByQuery.length,
      buques: buquesByQuery.length,
      designaciones: desigByQuery.length,
    };

    let total = 0;
    let items: ContactosListItem[] = [];

    if (dto.view === 'contactos') {
      const filtered = contactosByQuery.filter((r) => {
        if (dto.tipo && r.tipo !== dto.tipo) return false;
        if (dto.confianza && r.confianza !== dto.confianza) return false;
        if (dto.tipoDominio && r.tipoDominio !== dto.tipoDominio) return false;
        if (dto.soloExt && /INIDEP|Subsecretar|Observador|Personal|Fundaci/.test(r.tipo || '')) {
          return false;
        }
        if (dto.conTel && !r.telefonos) return false;
        return true;
      });

      const sortBy = dto.sort || 'Más correos';
      filtered.sort((a, b) => {
        if (sortBy === 'Último envío') {
          return (b.ultimo || '').localeCompare(a.ultimo || '');
        }
        if (sortBy === 'Nombre A-Z') {
          return (a.nombre || a.email || '').localeCompare(b.nombre || b.email || '', 'es');
        }
        return (b.total || 0) - (a.total || 0);
      });

      total = filtered.length;
      const sliced = filtered.slice((page - 1) * limit, page * limit);
      items = sliced.map(
        (r): ContactoListItem => ({
          id: String(r.id),
          nombre: r.nombre,
          nombres: r.nombres,
          email: r.email,
          tipo: r.tipo,
          entidad: r.entidad,
          rol: r.rol,
          confianza: r.confianza,
          tipoDominio: r.tipoDominio,
          total: r.total,
          para: r.para,
          cc: r.cc,
          ultimo: r.ultimo,
          designaciones: r.designaciones,
          buques: Array.isArray(r.buques) ? r.buques.join('; ') : r.buques || '',
          telefonos: r.telefonos,
          coincidencias: this.whereMatched(
            r as unknown as Record<string, unknown>,
            tokens,
            contactosAllKeys,
          ),
        }),
      );
    } else if (dto.view === 'buques') {
      const filtered = buquesByQuery.filter((r) => {
        if (dto.tipo && r.tipo !== dto.tipo) return false;
        if (dto.localidad && r.localidad !== dto.localidad) return false;
        if (dto.fuente && r.fuente !== dto.fuente) return false;
        if (dto.conCorreos && !(r.menciones > 0)) return false;
        if (dto.noCoincide && !/^No coincide/.test(r.coincide || '')) return false;
        return true;
      });

      const sortBy = dto.sort || 'Más mencionados';
      filtered.sort((a, b) => {
        if (sortBy === 'Nombre A-Z') {
          return (a.buque || '').localeCompare(b.buque || '', 'es');
        }
        if (sortBy === 'Última mención') {
          return (b.ultima || '').localeCompare(a.ultima || '');
        }
        return (b.menciones || 0) - (a.menciones || 0) || (a.buque || '').localeCompare(b.buque || '', 'es');
      });

      total = filtered.length;
      const sliced = filtered.slice((page - 1) * limit, page * limit);
      items = sliced.map(
        (r): BuqueListItem => ({
          id: r.id,
          buque: r.buque,
          matricula: r.matricula,
          fuente: r.fuente,
          empresa: r.empresa,
          agencia: r.agencia,
          tipo: r.tipo,
          localidad: r.localidad,
          menciones: r.menciones,
          desig: r.desig,
          ultima: r.ultima,
          coincide: r.coincide,
          telefonos: r.telefonos,
          coincidencias: this.whereMatched(
            r as unknown as Record<string, unknown>,
            tokens,
            buquesAllKeys,
          ),
        }),
      );
    } else {
      const filtered = desigByQuery.filter((r) => {
        if (dto.anio && !String(r.fecha || '').startsWith(dto.anio)) {
          return false;
        }
        return true;
      });

      const sortBy = dto.sort || 'Más recientes';
      filtered.sort((a, b) => {
        if (sortBy === 'Buque A-Z') {
          return (a.buque || '').localeCompare(b.buque || '', 'es');
        }
        if (sortBy === 'Observador A-Z') {
          return (a.observador || '').localeCompare(b.observador || '', 'es');
        }
        return (b.fecha || '').localeCompare(a.fecha || '');
      });

      total = filtered.length;
      const sliced = filtered.slice((page - 1) * limit, page * limit);
      items = sliced.map(
        (r): DesignacionListItem => ({
          id: r.id,
          fecha: r.fecha,
          buque: r.buque,
          observador: r.observador,
          para: r.para,
          cc: r.cc,
          asunto: r.asunto,
          coincidencias: this.whereMatched(
            r as unknown as Record<string, unknown>,
            tokens,
            desigAllKeys,
          ),
        }),
      );
    }

    return {
      view: dto.view,
      total,
      page,
      limit,
      hasMore: page * limit < total,
      counts,
      items,
    };
  }

  private resolveBuqueRefs(buquesVal?: string | string[]): RelatedRef[] {
    if (!buquesVal) return [];
    const list = Array.isArray(buquesVal)
      ? buquesVal.map((s) => String(s).trim()).filter(Boolean)
      : String(buquesVal)
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean);

    return list.map((nombre) => {
      const match = this.buqueByNormName.get(this.norm(nombre));
      return {
        id: match?.id,
        label: nombre,
        secondary: match?.matricula || undefined,
      };
    });
  }

  private resolveContactRefs(
    listVal?: string | Array<string | number>,
    separator = ';',
  ): RelatedRef[] {
    if (!listVal) return [];

    if (Array.isArray(listVal)) {
      const refs: RelatedRef[] = [];
      for (const item of listVal) {
        if (typeof item === 'number' || /^\d+$/.test(String(item).trim())) {
          const contacto = this.contactoById.get(String(item).trim());
          if (contacto) {
            refs.push({
              id: String(contacto.id),
              label: contacto.nombre || contacto.email,
              secondary: contacto.email || contacto.entidad || undefined,
            });
          }
        } else {
          const raw = String(item).trim();
          if (!raw) continue;
          const emailMatch = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
          const email = emailMatch ? emailMatch[0] : '';
          const contacto =
            (email ? this.contactoByEmail.get(this.norm(email)) : undefined) ??
            this.contactoByNormName.get(this.norm(raw));
          refs.push({
            id: contacto ? String(contacto.id) : undefined,
            label: contacto?.nombre || raw,
            secondary:
              email && email !== (contacto?.nombre || raw)
                ? email
                : contacto?.email || contacto?.entidad || undefined,
          });
        }
      }
      return refs;
    }

    return String(listVal)
      .split(separator)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((raw) => {
        const emailMatch = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
        const email = emailMatch ? emailMatch[0] : '';
        const contacto =
          (email ? this.contactoByEmail.get(this.norm(email)) : undefined) ??
          this.contactoByNormName.get(this.norm(raw));
        return {
          id: contacto ? String(contacto.id) : undefined,
          label: contacto?.nombre || raw,
          secondary:
            email && email !== (contacto?.nombre || raw)
              ? email
              : contacto?.email || contacto?.entidad || undefined,
        };
      });
  }

  getDetalle(
    view: ContactosViewType,
    id: string,
  ): ContactoDetalleResponse | BuqueDetalleResponse | DesignacionDetalleResponse {
    this.ensureLoaded();

    if (view === 'contactos') {
      const record =
        this.contactoById.get(id) ?? this.contactoByEmail.get(this.norm(id));
      if (!record) {
        throw new NotFoundException('No se encontró el contacto solicitado.');
      }
      return {
        ...record,
        id: String(record.id),
        buques: Array.isArray(record.buques)
          ? record.buques.join('; ')
          : record.buques || '',
        buquesRefs: this.resolveBuqueRefs(record.buques),
        coDestinatariosRefs: this.resolveContactRefs(record.coDestinatarios, ';'),
      };
    }

    if (view === 'buques') {
      const record =
        this.buqueById.get(id) ?? this.buqueByNormName.get(this.norm(id));
      if (!record) {
        throw new NotFoundException('No se encontró el buque solicitado.');
      }
      return {
        ...record,
        contactosRefs: this.resolveContactRefs(record.contactos, ';'),
      };
    }

    const record = this.designacionById.get(id);
    if (!record) {
      throw new NotFoundException('No se encontró la designación solicitada.');
    }

    const buqueMatch = record.buque
      ? this.buqueByNormName.get(this.norm(record.buque))
      : undefined;

    return {
      ...record,
      buqueRef: record.buque
        ? {
            id: buqueMatch?.id,
            label: record.buque,
            secondary: buqueMatch?.matricula || undefined,
          }
        : undefined,
      paraRefs: this.resolveContactRefs(record.para, ';'),
      ccRefs: this.resolveContactRefs(record.cc, ';'),
    };
  }
}
