import { computed, onMounted, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import contactosService from '../services/contactos.service';
import type {
  ContactosDetalleResponse,
  ContactosListItem,
  ContactosMetadataResponse,
  ContactosViewType,
  SearchCounts,
} from '../interfaces/contactos.interface';
import { extractSearchTerms } from '../utils/highlight';

const DEFAULT_SORTS: Record<ContactosViewType, string> = {
  contactos: 'Más correos',
  buques: 'Más mencionados',
  designaciones: 'Más recientes',
};

export function useContactosSearch() {
  const metadata = ref<ContactosMetadataResponse | null>(null);
  const view = ref<ContactosViewType>('contactos');
  const query = ref('');

  // Filtros compartidos / específicos por vista
  const tipo = ref('');
  const confianza = ref('');
  const tipoDominio = ref('');
  const localidad = ref('');
  const fuente = ref('');
  const anio = ref('');

  const soloExt = ref(false);
  const conTel = ref(false);
  const conCorreos = ref(false);
  const noCoincide = ref(false);

  const sort = ref(DEFAULT_SORTS.contactos);
  const page = ref(1);
  const limit = 60;

  const items = ref<ContactosListItem[]>([]);
  const total = ref(0);
  const hasMore = ref(false);
  const counts = ref<SearchCounts>({
    contactos: 0,
    buques: 0,
    designaciones: 0,
  });

  const isLoading = ref(false);
  const isLoadingMore = ref(false);

  const selectedRef = ref<{ view: ContactosViewType; id: string } | null>(null);
  const detalle = ref<ContactosDetalleResponse | null>(null);
  const isLoadingDetalle = ref(false);

  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  let searchSeq = 0;
  let detalleSeq = 0;

  const highlightTerms = computed(() => extractSearchTerms(query.value));

  const hasActiveFilters = computed(() => {
    return Boolean(
      query.value.trim() ||
        tipo.value ||
        confianza.value ||
        tipoDominio.value ||
        localidad.value ||
        fuente.value ||
        anio.value ||
        soloExt.value ||
        conTel.value ||
        conCorreos.value ||
        noCoincide.value,
    );
  });

  const sortOptions = computed(() => {
    return metadata.value?.sorts[view.value] ?? [DEFAULT_SORTS[view.value]];
  });

  const executeSearch = async (append = false) => {
    const seq = ++searchSeq;
    if (append) {
      isLoadingMore.value = true;
    } else {
      isLoading.value = true;
    }

    try {
      const res = await contactosService.search({
        view: view.value,
        q: query.value,
        tipo: tipo.value || undefined,
        confianza: confianza.value || undefined,
        tipoDominio: tipoDominio.value || undefined,
        localidad: localidad.value || undefined,
        fuente: fuente.value || undefined,
        anio: anio.value || undefined,
        soloExt: soloExt.value || undefined,
        conTel: conTel.value || undefined,
        conCorreos: conCorreos.value || undefined,
        noCoincide: noCoincide.value || undefined,
        sort: sort.value || undefined,
        page: page.value,
        limit,
      });

      if (seq !== searchSeq) return;

      if (append) {
        items.value = [...items.value, ...res.items];
      } else {
        items.value = res.items;
      }
      total.value = res.total;
      hasMore.value = res.hasMore;
      counts.value = res.counts;
    } catch {
      if (seq !== searchSeq) return;
      toast.error('No se pudo realizar la consulta de contactos. Intente nuevamente.');
    } finally {
      if (seq === searchSeq) {
        isLoading.value = false;
        isLoadingMore.value = false;
      }
    }
  };

  const resetFiltersOnly = () => {
    tipo.value = '';
    confianza.value = '';
    tipoDominio.value = '';
    localidad.value = '';
    fuente.value = '';
    anio.value = '';
    soloExt.value = false;
    conTel.value = false;
    conCorreos.value = false;
    noCoincide.value = false;
  };

  const switchView = (nextView: ContactosViewType) => {
    if (view.value === nextView) return;
    view.value = nextView;
    resetFiltersOnly();
    sort.value = DEFAULT_SORTS[nextView];
    page.value = 1;
    selectedRef.value = null;
    detalle.value = null;
    void executeSearch(false);
  };

  const clearAll = () => {
    query.value = '';
    resetFiltersOnly();
    page.value = 1;
    void executeSearch(false);
  };

  const loadMore = () => {
    if (!hasMore.value || isLoadingMore.value) return;
    page.value += 1;
    void executeSearch(true);
  };

  const openDetail = async (targetView: ContactosViewType, id: string) => {
    const seq = ++detalleSeq;
    selectedRef.value = { view: targetView, id };
    isLoadingDetalle.value = true;

    try {
      const data = await contactosService.getDetalle(targetView, id);
      if (seq !== detalleSeq) return;
      detalle.value = data;
    } catch {
      if (seq !== detalleSeq) return;
      toast.error('No se pudo cargar el detalle del registro seleccionado.');
      selectedRef.value = null;
      detalle.value = null;
    } finally {
      if (seq === detalleSeq) {
        isLoadingDetalle.value = false;
      }
    }
  };

  const closeDetail = () => {
    selectedRef.value = null;
    detalle.value = null;
  };

  const jumpToSearch = (targetView: ContactosViewType, nextQuery: string) => {
    view.value = targetView;
    resetFiltersOnly();
    sort.value = DEFAULT_SORTS[targetView];
    query.value = nextQuery;
    page.value = 1;
    selectedRef.value = null;
    detalle.value = null;
    void executeSearch(false);
  };

  const copyText = async (text: string, label = 'Dato') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado al portapapeles: ${text}`);
    } catch {
      toast.error('No se pudo copiar al portapapeles.');
    }
  };

  watch(query, () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      page.value = 1;
      void executeSearch(false);
    }, 200);
  });

  watch(
    [tipo, confianza, tipoDominio, localidad, fuente, anio, soloExt, conTel, conCorreos, noCoincide, sort],
    () => {
      page.value = 1;
      void executeSearch(false);
    },
  );

  onMounted(async () => {
    try {
      const meta = await contactosService.getMetadata();
      metadata.value = meta;
      counts.value = meta.counts;
    } catch {
      toast.error('No se pudieron cargar los metadatos de contactos.');
    }
    await executeSearch(false);
  });

  return {
    metadata,
    view,
    query,
    tipo,
    confianza,
    tipoDominio,
    localidad,
    fuente,
    anio,
    soloExt,
    conTel,
    conCorreos,
    noCoincide,
    sort,
    sortOptions,
    items,
    total,
    hasMore,
    counts,
    isLoading,
    isLoadingMore,
    selectedRef,
    detalle,
    isLoadingDetalle,
    highlightTerms,
    hasActiveFilters,
    switchView,
    clearAll,
    loadMore,
    openDetail,
    closeDetail,
    jumpToSearch,
    copyText,
  };
}
