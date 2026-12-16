<template>
  <AdminLayout :title="displayTitle" :description="displayDescription">
    <div class="max-w-6xl mx-auto pb-12 px-4 sm:px-6 lg:px-8">
      <!-- Header Actions & Meta -->
      <div class="mb-8 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex flex-wrap items-center gap-4">
          <button @click="goBack"
            class="group flex items-center gap-2 text-sm font-semibold text-primary hover:opacity-80 transition-all bg-primary/10 px-3 py-1.5 rounded-lg">
            <ArrowLeftIcon class="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            Volver
          </button>

          <div
            class="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider rounded-full border border-primary/20">
            <div class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></div>
            {{ marea.estado_nombre }}
          </div>

          <div
            v-if="marea.estado_codigo === 'EN_EJECUCION' && (!etapas[etapas.length - 1] || etapas[etapas.length - 1].fechaArribo)"
            class="flex items-center gap-2 px-3 py-1.5 bg-info/10 text-info text-xs font-bold uppercase tracking-wider rounded-full border border-info/20">
            En Tierra
          </div>
        </div>

        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button v-if="!isReadOnly"
            class="px-5 py-2.5 text-sm font-semibold text-text-muted bg-surface border border-border rounded-xl hover:bg-surface-muted transition-all shadow-sm active:scale-95 text-center"
            @click="goBack">
            Descartar
          </button>
          <button v-if="!isReadOnly"
            class="px-5 py-2.5 text-sm font-semibold text-primary-fg bg-primary border border-transparent rounded-xl hover:opacity-90 transition-all shadow-md shadow-primary/20 active:scale-95 flex items-center justify-center gap-2"
            @click="saveChanges">
            <CheckIcon class="w-4 h-4" />
            Guardar Cambios
          </button>
        </div>
      </div>

      <!-- Correction/Locked Banner -->
      <div v-if="marea.estado_codigo === 'EN_CORRECCION'"
        class="mb-8 p-4 bg-error/5 border border-error/20 rounded-2xl flex flex-col sm:flex-row items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
        <div
          class="w-12 h-12 rounded-xl bg-error flex items-center justify-center text-error-fg shrink-0 shadow-lg shadow-error/20">
          <LockIcon class="w-6 h-6" />
        </div>
        <div class="flex-1 text-center sm:text-left">
          <h3 class="text-sm font-black text-error uppercase tracking-wider">
            Marea Bloqueada para Extracción
          </h3>
          <p class="text-xs text-error/80 mt-0.5 font-medium">
            En proceso de corrección por:
            <span class="font-bold underline">{{ marea.responsable_correccion }}</span>. Los datos finales no estarán
            disponibles hasta la nueva carga.
          </p>
        </div>
        <div
          class="px-4 py-2 bg-surface rounded-lg border border-border text-[10px] font-bold text-error uppercase tracking-widest whitespace-nowrap">
          Estado: En Revisión
        </div>
      </div>

      <!-- Main Navigation Tabs -->
      <div class="mb-8 border-b border-border overflow-x-auto custom-scrollbar">
        <div class="flex gap-8 min-w-max">
          <button v-for="tab in tabs" :key="tab.id" @click="activeTab = tab.id"
            class="pb-4 text-sm font-bold transition-all relative" :class="activeTab === tab.id
              ? 'text-primary'
              : 'text-text-muted hover:text-text'
              ">
            <div class="flex items-center gap-2">
              <component :is="tab.icon" class="w-4 h-4" />
              {{ tab.label }}
            </div>
            <div v-if="activeTab === tab.id" class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full">
            </div>
          </button>
        </div>
      </div>

      <!-- Tab Content Area -->
      <div class="grid grid-cols-1 gap-8">
        <!-- 1. General Tab -->
        <div v-if="activeTab === 'general'" class="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div class="lg:col-span-2 space-y-8">
            <!-- Identification Card -->
            <div class="bg-surface border border-border rounded-2xl p-8 shadow-sm">
              <h3 class="text-lg font-bold text-text mb-6 flex items-center gap-2">
                <DocsIcon class="w-5 h-5 text-primary" />
                Designación
              </h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Año Marea</label>
                  <input v-model="marea.anio_marea" type="number" :disabled="!canEditDesignationFields"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="2023" />
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Nro. Marea</label>
                  <input v-model="marea.nro_marea" type="number" :disabled="!canEditDesignationFields"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="000" />
                </div>
                <!-- Observador Principal -->
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Observador Designado</label>
                  <SearchableSelect v-model="marea.observador_principal_id" :options="observadorCatalogOptions"
                    placeholder="Seleccione observador principal..." :icon="BeakerIcon" :disabled="!canEditDesignationFields" />
                </div>
              </div>
            </div>

            <!-- Ship & Fishery Card -->
            <div class="bg-surface border border-border rounded-2xl p-8 shadow-sm">
              <h3 class="text-lg font-bold text-text mb-6 flex items-center gap-2">
                <ShipIcon class="w-5 h-5 text-info" />
                Buque y Pesquería
              </h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Buque Seleccionado</label>
                  <SearchableSelect v-model="marea.id_buque" :options="buqueOptions" placeholder="Seleccione buque..."
                    :disabled="!canEditDesignationFields" />
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Pesquería</label>
                  <SearchableSelect v-model="marea.id_pesqueria" :options="pesqueriaOptions"
                    placeholder="Seleccione pesquería..." :disabled="!canEditDesignationFields" />
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Arte Principal</label>
                  <SearchableSelect v-model="marea.id_arte_principal" :options="arteOptions"
                    placeholder="Seleccione arte..." :disabled="!canEditDesignationFields" />
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Fecha Zarpada Est.</label>
                  <DatePicker v-model="marea.fecha_zarpada_estimada" :show-time="false" :disabled="isReadOnly" />
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Tipo de Marea</label>
                  <select v-model="marea.tipo_marea" :disabled="!canEditDesignationFields"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60">
                    <option :value="TipoMarea.MC">{{ TIPO_MAREA_DESC[TipoMarea.MC] }}</option>
                    <option :value="TipoMarea.CI">{{ TIPO_MAREA_DESC[TipoMarea.CI] }}</option>
                  </select>
                </div>
                <div class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Días Estimados</label>
                  <input v-model="marea.dias_estimados" type="number" :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="0" />
                </div>
              </div>
            </div>



            <!-- Observer Dates & Zona Austral -->
            <div class="bg-surface border border-border rounded-2xl p-8 shadow-sm">
              <h3 class="text-lg font-bold text-text mb-6 flex items-center gap-2">
                <CalenderIcon class="w-5 h-5 text-primary" />
                {{ esPrincipalMonotributista ? 'Fechas del Observador' : 'Fechas del Observador y Zona Austral' }}
              </h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between mb-1.5">
                    <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Inicio Observador</label>
                    <label class="flex items-center gap-1.5 cursor-pointer group" title="Marcar como validada manualmente">
                      <input type="checkbox" v-model="marea.inicio_validado" @change="confirmManualValidation('inicio', $event)" :disabled="isReadOnly"
                        class="rounded text-primary border-border focus:ring-primary/20 bg-surface disabled:opacity-50" />
                      <span class="text-[10px] uppercase font-bold text-text-muted group-hover:text-primary transition-colors">Validada</span>
                    </label>
                  </div>
                  <DatePicker v-model="marea.fecha_inicio_observador" :show-time="false" :disabled="isReadOnly" />
                </div>
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between mb-1.5">
                    <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Fin Observador</label>
                    <label class="flex items-center gap-1.5 cursor-pointer group" title="Marcar como validada manualmente">
                      <input type="checkbox" v-model="marea.fin_validado" @change="confirmManualValidation('fin', $event)" :disabled="isReadOnly"
                        class="rounded text-primary border-border focus:ring-primary/20 bg-surface disabled:opacity-50" />
                      <span class="text-[10px] uppercase font-bold text-text-muted group-hover:text-primary transition-colors">Validada</span>
                    </label>
                  </div>
                  <DatePicker v-model="marea.fecha_fin_observador" :show-time="false" :disabled="isReadOnly" />
                </div>
                <div v-if="!esPrincipalMonotributista" class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Días Zona Austral</label>
                  <input v-model="marea.dias_zona_austral" type="number" @input="checkManualMode" :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="0" />
                </div>
                <div v-if="!esPrincipalMonotributista" class="space-y-1.5">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted">Cálculo Zona Austral</label>
                  <div class="flex items-center gap-2 py-3 px-1">
                    <span v-if="marea.tipo_calculo_zona_austral === 'AUTOMATICO'"
                      class="px-2.5 py-1 rounded-md bg-success/10 text-success text-xs font-bold uppercase tracking-wider border border-success/20 flex items-center gap-1.5">
                      <div class="w-2 h-2 rounded-full bg-success"></div>
                      Automático
                    </span>
                    <span v-else
                      class="px-2.5 py-1 rounded-md bg-warning/10 text-warning text-xs font-bold uppercase tracking-wider border border-warning/20 flex items-center gap-1.5">
                      <div class="w-2 h-2 rounded-full bg-warning"></div>
                      Manual
                    </span>
                  </div>
                </div>
                <!-- Detalle Zona Austral -->
                <div v-if="!esPrincipalMonotributista" class="md:col-span-2">
                  <div class="flex items-center justify-between mb-2 px-1">
                    <span class="text-xs font-bold uppercase tracking-wider text-text-muted">Detalle de Cálculos</span>
                    <button v-if="!isReadOnly" @click="loadZonaAustralData" :disabled="loadingZonaAustral"
                      class="text-[10px] font-black uppercase text-primary hover:underline flex items-center gap-1">
                      <RefreshIcon class="w-3 h-3" :class="{ 'animate-spin': loadingZonaAustral }" />
                      {{ loadingZonaAustral ? 'Calculando...' : 'Recalcular Ahora' }}
                    </button>
                  </div>
                  <ZonaAustralDetalle v-if="marea.tipo_calculo_zona_austral === 'AUTOMATICO'" :data="zonaAustralData" />
                  <div v-else
                    class="p-4 bg-surface-muted/50 rounded-2xl border border-dashed border-border text-center">
                    <p class="text-[10px] text-text-muted font-medium italic">
                      Modo manual activado. Presione recalcular para volver al valor técnico.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Francos Compensatorios -->
            <div v-if="mostrarFichaFrancos" class="bg-surface border border-border rounded-2xl p-8 shadow-sm">
              <div class="flex items-center justify-between mb-6">
                <h3 class="text-lg font-bold text-text flex items-center gap-2">
                  <CalenderIcon class="w-5 h-5 text-primary" />
                  Francos Compensatorios
                </h3>
                <button
                  type="button"
                  @click="loadFrancosData"
                  :disabled="loadingFrancos"
                  class="text-[10px] font-black uppercase text-primary hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshIcon class="w-3 h-3" :class="{ 'animate-spin': loadingFrancos }" />
                  {{ loadingFrancos ? 'Calculando...' : 'Actualizar' }}
                </button>
              </div>

              <MareaFrancosDetalle :data="francosData" :loading="loadingFrancos" />
            </div>
          </div>

          <!-- Sidebar on General Tab -->
          <div class="space-y-8">
            <!-- Metadata Card -->
            <div class="bg-surface-muted border border-border rounded-2xl p-6">
              <h4 class="text-xs font-bold uppercase tracking-wider text-text-muted/60 mb-4">
                Metadatos de Seguimiento
              </h4>
              <div class="space-y-3">
                <div class="flex justify-between text-sm">
                  <span class="text-text-muted">Fecha Creación</span>
                  <span class="font-medium text-text">{{ formatDate(marea.fecha_creacion) }}</span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-text-muted">Últ. Actualización</span>
                  <span class="font-medium text-text">{{ formatDate(marea.fecha_ultima_actualizacion) }}</span>
                </div>
                <div class="pt-4 border-t border-border">
                  <div class="flex items-center gap-2">
                    <input type="checkbox" v-model="marea.activo" :disabled="isReadOnly"
                      class="rounded border-border text-primary focus:ring-primary/20 disabled:opacity-50" />
                    <span class="text-sm font-medium text-text">Marea Activa</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Notes Quick Access -->
            <div class="bg-warning/10 border border-warning/20 rounded-2xl p-6">
              <h4 class="text-xs font-bold uppercase tracking-wider text-warning mb-3 flex items-center gap-2">
                <InfoIcon class="w-4 h-4" />
                Observaciones Importantes
              </h4>
              <textarea v-model="marea.observaciones" rows="4" :readonly="isReadOnly"
                class="w-full bg-transparent border-none text-sm text-warning focus:ring-0 placeholder:text-warning/40 resize-none font-medium"
                placeholder="Añada notas que otros usuarios verán inmediatamente..."></textarea>
            </div>
          </div>
        </div>

        <!-- 2. Etapas Tab -->
        <div v-if="activeTab === 'etapas'" class="space-y-6">
          <div class="flex items-center justify-between mb-2">
            <div>
              <h3 class="text-lg font-bold text-text">Etapas de Navegación</h3>
              <p class="text-xs text-text-muted mt-1">Gestione los tramos del viaje, puertos y fechas reales.</p>
            </div>
          </div>

          <NavigationStagesEditor v-model="etapas" :puertoOptions="puertoOptions" :pesqueriaOptions="pesqueriaOptions"
            :tipoMarea="marea?.tipo_marea"
            :observadorPrincipalId="marea.observador_principal_id || marea.observadorPrincipalId || marea.id_observador_principal"
            :observadorPrincipalNombre="marea.observador"
            :observadoresPlanificados="(marea as any)?.metadata?.observadoresSecundariosPlanificados || (marea as any)?.observadoresSecundariosPlanificados || []"
            :puertoBaseId="marea.puertoBaseId" :defaultPesqueriaId="marea.id_pesqueria" :readOnly="isReadOnly"
            :mareaId="marea.id" @action-success="(msg: string) => toast.success(msg)"
            @action-error="(msg: string) => toast.error(msg)" @action-warning="(msg: string) => toast.warning(msg)" />
        </div>

        <!-- 3. Flujo Tab -->
        <div v-if="activeTab === 'workflow'" class="max-w-3xl mx-auto w-full">
          <div class="relative pl-8 space-y-10 border-l-2 border-border ml-4">
            <div v-for="mov in movimientos" :key="mov.id" class="relative">
              <div class="absolute -left-[41px] top-0 w-5 h-5 rounded-full bg-surface border-4"
                :class="mov.evento === 'CAMBIO_ESTADO' ? 'border-primary' : 'border-border'"></div>
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-primary uppercase">{{ mov.evento }}</span>
                    <span class="text-xs text-text-muted/40">•</span>
                    <span class="text-xs font-semibold text-text-muted flex items-center gap-1">
                      <UserCircleIcon class="w-3.5 h-3.5" />
                      {{ mov.usuario }}
                    </span>
                  </div>
                  <span class="text-[11px] text-text-muted/60">{{ mov.fecha }}</span>
                </div>
                <div
                  v-if="mov.detalle || mov.comentarios || mov.estado_desde || mov.estado_hasta || mov.cantidad_muestras_otolitos"
                  class="bg-surface-muted border border-border p-4 rounded-xl">
                  <p v-if="mov.detalle" class="text-sm text-text font-medium mb-3">{{ mov.detalle }}</p>

                  <!-- User Comments -->
                  <div v-if="mov.comentarios" class="mb-4 p-3 bg-primary/5 border-l-2 border-l-primary rounded-r-lg">
                    <p class="text-xs text-primary font-bold uppercase tracking-wider mb-1 flex items-center gap-1">
                      <ChatIcon class="w-3 h-3" />
                      Comentario del usuario
                    </p>
                    <p class="text-sm text-text-muted whitespace-pre-wrap italic">"{{ mov.comentarios }}"</p>
                  </div>

                  <div v-if="mov.estado_desde || mov.estado_hasta || mov.cantidad_muestras_otolitos"
                    class="flex flex-wrap gap-2 pt-2 border-t border-border">
                    <span v-if="mov.estado_desde"
                      class="text-[10px] px-2 py-0.5 bg-surface rounded border border-border text-text-muted">Estado
                      desde: {{ mov.estado_desde }}</span>
                    <span v-if="mov.estado_hasta"
                      class="text-[10px] px-2 py-0.5 bg-surface rounded border border-border text-text-muted">Estado
                      hasta: {{ mov.estado_hasta }}</span>
                    <span v-if="mov.cantidad_muestras_otolitos"
                      class="text-[10px] px-2 py-0.5 bg-surface rounded border border-border text-text-muted">Muestras:
                      {{ mov.cantidad_muestras_otolitos }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 5. Documentación Tab -->
        <div v-if="activeTab === 'docs'" class="space-y-16">
          
          <!-- Sección de Pasajes (IA) -->
          <div class="space-y-6">
            <div class="flex items-center justify-between px-2">
              <h3 class="text-xs font-black uppercase tracking-[0.25em] text-primary flex items-center gap-4">
                <div class="w-10 h-[2px] bg-gradient-to-r from-primary to-transparent rounded-full"></div>
                Pasajes y Avisos de Viaje (Proceso IA)
              </h3>
              <span class="text-[10px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                {{ getFilesByCategory('PASAJE').length }} archivos
              </span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <!-- File Cards para Pasajes -->
              <div v-for="file in getFilesByCategory('PASAJE')" :key="file.id"
                class="bg-surface border border-border rounded-3xl p-6 shadow-sm hover:shadow-xl hover:scale-[1.02] hover:border-primary/30 transition-all duration-300 group flex items-center gap-5 relative overflow-hidden">
                
                <div class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform duration-300"
                  :class="getFormatColor(file.formato)">
                  <FileTextIcon v-if="['PDF', 'DOCX'].includes(file.formato)" class="w-7 h-7" />
                  <RefreshIcon v-else class="w-7 h-7 rotate-45" />
                </div>

                <div class="flex-1 min-w-0">
                  <h4 class="text-sm font-bold text-text truncate group-hover:text-primary transition-colors">
                    {{ file.nombre }}
                  </h4>
                  <div class="flex items-center flex-wrap gap-2 mt-1.5 text-text-muted/60">
                    <span class="text-[10px] font-black uppercase tracking-tight">{{ file.formato }}</span>
                    <span class="w-1 h-1 rounded-full bg-border"></span>
                    <span class="text-[10px] font-medium">{{ file.fecha }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-1">
                  <!-- Botón Eliminar Pasaje -->
                  <button v-if="!isReadOnly" @click="confirmDeletePasaje(file.id)"
                    class="p-2.5 text-text-muted hover:text-error hover:bg-error/10 rounded-xl transition-all active:scale-95"
                    title="Eliminar Pasaje">
                    <TrashIcon class="w-5 h-5" />
                  </button>
                  <button
                    class="p-2.5 text-text-muted hover:text-primary hover:bg-primary/10 rounded-xl transition-all active:scale-95"
                    title="Descargar Archivo">
                    <DownloadIcon class="w-5 h-5" />
                  </button>
                </div>
              </div>

              <!-- Upload Placeholder for Pasajes -->
              <button v-if="!isReadOnly" @click="triggerPasajeUpload" :disabled="isUploadingPasaje"
                class="border-2 border-dashed border-primary/40 rounded-3xl p-6 flex items-center justify-center gap-4 text-primary hover:bg-primary/5 transition-all duration-300 group shadow-sm active:scale-95 disabled:opacity-50">
                <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                  <RefreshIcon v-if="isUploadingPasaje" class="w-5 h-5 animate-spin" />
                  <CloudUploadIcon v-else class="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
                <span class="text-xs font-black uppercase tracking-widest">{{ isUploadingPasaje ? 'Subiendo...' : 'Adjuntar Pasaje' }}</span>
              </button>
              
              <input type="file" ref="pasajeFileInput" class="hidden" accept=".pdf,image/*" multiple @change="handlePasajeUpload" />
            </div>
          </div>
          <div v-for="cat in docCategories" :key="cat.id" class="space-y-6">
            <div class="flex items-center justify-between px-2">
              <h3 class="text-xs font-black uppercase tracking-[0.25em] text-text-muted/60 flex items-center gap-4">
                <div class="w-10 h-[2px] bg-gradient-to-r from-primary to-transparent rounded-full"></div>
                {{ cat.label }}
              </h3>
              <span class="text-[10px] font-bold bg-surface-muted text-text-muted px-2 py-0.5 rounded-full">{{
                getFilesByCategory(cat.id).length }} archivos</span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <!-- Extraction Blocked Warning for DATOS Category -->
              <div v-if="cat.id === 'DATOS' && marea.estado_codigo === 'EN_CORRECCION'"
                class="md:col-span-2 lg:col-span-3 bg-warning/5 border border-dashed border-warning/20 rounded-3xl p-6 flex items-center gap-5">
                <div
                  class="w-12 h-12 rounded-2xl bg-warning/10 flex items-center justify-center text-warning shrink-0 shadow-sm">
                  <LockIcon class="w-6 h-6" />
                </div>
                <div>
                  <h4 class="text-sm font-black text-warning uppercase tracking-wider">
                    Extracción de datos bloqueada temporalmente
                  </h4>
                  <p class="text-xs text-warning/80 mt-1 font-medium italic">
                    La descarga de archivos de datos está restringida mientras se procesan las
                    correcciones enviadas. Los archivos volverán a estar disponibles tras la validación final.
                  </p>
                </div>
              </div>

              <!-- File Cards -->
              <div v-for="file in getFilesByCategory(cat.id)" :key="file.id"
                class="bg-surface border border-border rounded-3xl p-6 shadow-sm hover:shadow-xl hover:scale-[1.02] hover:border-primary/30 transition-all duration-300 group flex items-center gap-5 relative overflow-hidden">
                <!-- Format Icon -->
                <div
                  class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform duration-300"
                  :class="getFormatColor(file.formato)">
                  <FileTextIcon v-if="['PDF', 'DOCX'].includes(file.formato)" class="w-7 h-7" />
                  <RefreshIcon v-else class="w-7 h-7 rotate-45" />
                </div>

                <div class="flex-1 min-w-0">
                  <h4 class="text-sm font-bold text-text truncate group-hover:text-primary transition-colors">
                    {{ file.nombre || (file.file?.name) || 'Archivo' }}
                  </h4>
                  <div class="flex items-center flex-wrap gap-2 mt-1.5 text-text-muted/60">
                    <span class="text-[10px] font-black uppercase tracking-tight">{{ file.formato || (file.file?.name.split('.').pop()?.toUpperCase()) || 'N/D' }}</span>
                    <span class="w-1 h-1 rounded-full bg-border"></span>
                    <span class="text-[10px] font-medium">{{ file.fecha || 'Pendiente de guardar' }}</span>
                    <template v-if="file.tipo_archivo">
                      <span class="w-1 h-1 rounded-full bg-border"></span>
                      <span class="text-[10px] font-medium">{{ file.tipo_archivo }}</span>
                    </template>
                    <template v-if="file.version">
                      <span class="w-1 h-1 rounded-full bg-border"></span>
                      <span class="text-[10px] font-bold text-primary">v{{ file.version }}</span>
                    </template>
                  </div>
                </div>

                <div class="flex items-center gap-1">
                  <button v-if="!file.tempId"
                    class="p-2.5 text-text-muted hover:text-primary hover:bg-primary/10 rounded-xl transition-all active:scale-95"
                    title="Descargar Archivo">
                    <DownloadIcon class="w-5 h-5" />
                  </button>
                  <button v-if="!isReadOnly"
                    @click="handleDeleteFile(file.tempId || file.id)"
                    class="p-2.5 text-text-muted hover:text-error hover:bg-error/10 rounded-xl transition-all active:scale-95"
                    title="Eliminar Archivo">
                    <TrashIcon class="w-5 h-5" />
                  </button>
                </div>
              </div>

              <!-- Upload Placeholder for Category -->
              <button v-if="!isReadOnly" @click="triggerFileUpload(cat.id)"
                class="border-2 border-dashed border-border rounded-3xl p-6 flex items-center justify-center gap-4 text-text-muted/40 hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all duration-300 group shadow-sm active:scale-95">
                <div
                  class="w-10 h-10 rounded-full bg-surface-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                  <CloudUploadIcon class="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
                <span class="text-xs font-black uppercase tracking-widest">Adjuntar {{ cat.shortLabel }}</span>
              </button>
              <input :id="'fileUpload_' + cat.id" type="file" class="hidden" @change="handleFileUpload($event, cat.id)" multiple />
            </div>
          </div>
        </div>

        <!-- 6. Administrativo Tab -->
        <div v-if="activeTab === 'admin'" class="max-w-3xl">
          <div class="bg-surface border border-border rounded-[2.5rem] p-12 shadow-2xl relative overflow-hidden">
            <!-- Decorative Elements -->
            <div class="absolute -top-16 -right-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl animate-pulse"></div>
            <div class="absolute -bottom-16 -left-16 w-48 h-48 bg-info/5 rounded-full blur-3xl"></div>

            <div class="relative">
              <div class="flex items-center gap-4 mb-10">
                <div
                  class="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center text-primary-fg shadow-lg shadow-primary/30">
                  <ShieldIcon class="w-6 h-6" />
                </div>
                <div>
                  <h3 class="text-2xl font-black text-text leading-tight font-outfit">
                    Protocolización Oficial
                  </h3>
                  <p class="text-sm text-text-muted font-medium opacity-80 mt-0.5 font-outfit">
                    Gestione el registro legal y el cierre administrativo de la marea.
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div class="space-y-2">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted ml-1">Nro.
                    Protocolización</label>
                  <input v-model="marea.nro_protocolizacion" type="number" :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="0000" />
                </div>
                <div class="space-y-2">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted ml-1">Año
                    Protocolización</label>
                  <input v-model="marea.anio_protocolizacion" type="number" :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-surface-muted border-none rounded-2xl focus:ring-2 focus:ring-primary/20 text-text transition-all font-medium outline-none disabled:opacity-60"
                    placeholder="2024" />
                </div>
                <div class="sm:col-span-2 space-y-2">
                  <label class="text-xs font-bold uppercase tracking-wider text-text-muted ml-1">Fecha de
                    Registro</label>
                  <DatePicker v-model="marea.fecha_protocolizacion" :show-time="false" :disabled="isReadOnly" />
                </div>
              </div>

              <div class="mt-12 p-6 bg-info/5 rounded-3xl border border-info/10 flex gap-5 items-start">
                <div class="w-10 h-10 rounded-xl bg-info/10 flex items-center justify-center text-info shrink-0">
                  <InfoCircleIcon class="w-6 h-6" />
                </div>
                <p class="text-xs text-info leading-relaxed font-medium">
                  <span class="font-black uppercase tracking-tighter block mb-1">Aviso Importante</span>
                  Al asignar un número de protocolización, la marea pasará automáticamente al estado
                  <strong class="font-bold">PROTOCOLIZADA</strong>. Esto bloqueará permanentemente la edición de los
                  datos
                  operativos y de captura para asegurar la integridad legal.
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- 7. Historial Alertas Tab -->
        <div v-if="activeTab === 'historial_alertas'" class="max-w-4xl mx-auto">
          <div class="bg-surface border border-border rounded-2xl p-6 shadow-sm">
            <h3 class="text-lg font-bold text-text mb-6 flex items-center gap-2">
              <BellIcon class="w-5 h-5 text-primary" />
              Registro de Incidentes y Alertas
            </h3>
            <AlertHistoryTab :referenceId="marea.id" />
          </div>
        </div>
      </div>
    </div>
    <!-- Edit Designada Dialog -->
    <EditMareaDesignadaDialog :show="showEditDesignadaDialog" :initial-data="marea" :marea-id="marea.id"
      @close="showEditDesignadaDialog = false" @success="handleEditSuccess" />

    <!-- Finalize Dialog -->
    <GestionEtapasMareaDialog :show="showFinalizarDialog" :mode="'FINALIZAR'" :marea="marea" :currentStages="etapas"
      :initialPortId="marea.puertoBaseId" @close="showFinalizarDialog = false" @confirm="handleFinalizeMarea" />

    <ConfirmationDialog
      :show="showValidationConfirm"
      title="Confirmar validación manual"
      :message="validationConfirmMessage"
      confirmText="Aceptar"
      cancelText="Cancelar"
      @confirm="showValidationConfirm = false"
      @close="handleValidationCancel"
    />

    <ConfirmationDialog
      :show="showDeletePasajeConfirm"
      title="Confirmar eliminación"
      message="¿Está seguro que desea eliminar este pasaje permanentemente?"
      confirmText="Eliminar"
      cancelText="Cancelar"
      @confirm="handleDeletePasaje"
      @close="showDeletePasajeConfirm = false"
    />

  </AdminLayout>
</template>

<script setup lang="ts">
import { formatDateUI, formatDateTimeUI, formatTimeUI } from '@/utils/date.utils';
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '@/components/layout/AdminLayout.vue'
import SearchableSelect from '@/components/common/SearchableSelect.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue'
import AlertHistoryTab from '../../alerts/components/AlertHistoryTab.vue'
import GestionEtapasMareaDialog from '../components/GestionEtapasMareaDialog.vue'
import EditMareaDesignadaDialog from '../components/EditMareaDesignadaDialog.vue'
import mareasService from '../services/mareas.service';
import NavigationStagesEditor from '../components/NavigationStagesEditor.vue'
import ZonaAustralDetalle from '../components/ZonaAustralDetalle.vue'
import MareaFrancosDetalle from '../components/MareaFrancosDetalle.vue'
import catalogosService from '../services/catalogos.service'
import { toast } from 'vue-sonner'
import { useAuthStore } from '@/modules/auth/stores/auth.store'
import { ValidRoles } from '@/modules/auth/interfaces/roles.enum'
import {
  ArrowLeftIcon,
  ShipIcon,
  BeakerIcon,
  DocsIcon,
  CheckIcon,
  CalenderIcon,
  PlusIcon,
  SettingsIcon,
  UserCircleIcon,
  HistoryIcon,
  MapPinIcon,
  FileTextIcon,
  InfoIcon,
  RefreshIcon,
  InfoCircleIcon,
  DownloadIcon,
  CloudUploadIcon,
  LockIcon,
  ShieldIcon,
  BellIcon,
  TrashIcon,
  WarningIcon,
  ChevronRightIcon,
  FlagIcon,
  EditIcon
} from '@/icons'
import { TipoMarea, TipoEtapa, TIPO_MAREA_DESC } from '../types/enums';
import { TipoCalculoZonaAustral } from '../types/marea.types';
import type { ZonaAustralResponse, MareaFrancosResponse } from '../types/marea.types';
const router = useRouter()
const activeTab = ref('general')

const route = useRoute()

const authStore = useAuthStore()
const showEditDesignadaDialog = ref(false)

const showValidationConfirm = ref(false)
const validationConfirmMessage = ref('')
const validationTipo = ref<'inicio' | 'fin'>('inicio')

const isUploadingPasaje = ref(false)
const pasajeFileInput = ref<HTMLInputElement | null>(null)
const showDeletePasajeConfirm = ref(false)
const pasajeToDelete = ref<string | null>(null)

const isReadOnly = computed(() => {
  const roles = authStore.user?.roles || []
  const canManage = roles.includes(ValidRoles.admin) || roles.includes(ValidRoles.tecnico)
  const isProtocolizada = marea.value.estado_codigo === 'PROTOCOLIZADA'

  return !canManage || isProtocolizada
})

const canEditDesignationFields = computed(() => {
  return !isReadOnly.value && (marea.value.estado_codigo === 'DESIGNADA' || marea.value.estado_codigo === 'A_REASIGNAR')
})

const tabs = [
  { id: 'general', label: 'Datos Generales', icon: DocsIcon },
  { id: 'etapas', label: 'Etapas y Puertos', icon: MapPinIcon },
  { id: 'workflow', label: 'Movimientos', icon: HistoryIcon },
  { id: 'docs', label: 'Documentación', icon: FileTextIcon },
  { id: 'admin', label: 'Administrativo', icon: SettingsIcon },
  { id: 'historial_alertas', label: 'Historial Alertas', icon: BellIcon },
]

const marea = ref<any>({
  etapas: [],
  observadores: []
});
const etapas = ref<any[]>([]);
const observadores = ref<any[]>([]);
const movimientos = ref<any[]>([]);
const archivos = ref<any[]>([]);
const archivosToUpload = ref<{ file: File, categoryId: string, tempId: string }[]>([]);
const archivosToDelete = ref<string[]>([]);
const fileInputRefs = ref<Record<string, HTMLInputElement | null>>({});

const observadorCatalog = ref<any[]>([]);
const originalObservadorPrincipalId = ref<string | null>(null);

const buqueOptions = ref<{ value: string; label: string }[]>([])
const pesqueriaOptions = ref<{ value: string; label: string }[]>([])
const arteOptions = ref<{ value: string; label: string }[]>([])
const puertos = ref<any[]>([])
const zonaAustralData = ref<ZonaAustralResponse | null>(null);
const loadingZonaAustral = ref(false);
const showZonaAustralBreakdown = ref(false);
const francosData = ref<MareaFrancosResponse | null>(null);
const loadingFrancos = ref(false);

const esPrincipalMonotributista = computed(() => {
  const obsPrincipal = observadorCatalog.value.find(o => o.id === marea.value.observador_principal_id);
  return (obsPrincipal?.tipoContrato || '').toUpperCase() === 'MONOTRIBUTISTA';
});

const mostrarFichaFrancos = computed(() => {
  if (loadingFrancos.value) {
    return !esPrincipalMonotributista.value;
  }
  if (francosData.value) {
    return francosData.value.observadores.length > 0;
  }
  return !esPrincipalMonotributista.value;
});

const puertoOptions = computed(() => puertos.value.map(p => ({ value: p.id, label: p.nombre })))

const observadorCatalogOptions = computed(() => {
  return observadorCatalog.value
    .filter(o => (o.activo && o.disponible && !o.conImpedimento) || o.id === originalObservadorPrincipalId.value)
    .sort((a, b) => a.apellido.localeCompare(b.apellido))
    .map(o => ({
      value: o.id,
      label: `${o.apellido}, ${o.nombre}`
    }))
})

const docCategories = [
  { id: 'PASAJE', label: 'Pasajes de Inicio/Fin de Marea', shortLabel: 'Pasaje' },
  { id: 'DATOS', label: 'Datos de a Bordo', shortLabel: 'Datos (DBF/ZIP)' },
  { id: 'INFORME_OBS', label: 'Informe del Observador', shortLabel: 'Informe OBS' },
  { id: 'PLANILLAS', label: 'Planillas Escaneadas', shortLabel: 'Planillas' },
  { id: 'INFORME_OFI', label: 'Informe de Oficina', shortLabel: 'Informe Oficina' },
  { id: 'PROTOCOLO', label: 'Informe Protocolizado', shortLabel: 'Protocolo' },
  { id: 'VARIOS', label: 'Otros Archivos', shortLabel: 'Archivo' },
]

const formatDate = (value?: string | Date | null) => formatDateUI(value)

const formatDateTime = (value?: string | Date | null) => formatDateTimeUI(value)


const getFileName = (ruta?: string) => {
  if (!ruta) return 'Archivo'
  const parts = ruta.split(/[\\/]/)
  return parts[parts.length - 1] || 'Archivo'
}

const getFileExtension = (ruta?: string) => {
  if (!ruta) return 'N/D'
  const name = getFileName(ruta)
  const parts = name.split('.')
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'N/D'
}

const resolveArchivoCategoria = (tipoArchivo?: string) => {
  if (!tipoArchivo) return 'VARIOS'
  if (tipoArchivo === 'PASAJE') return 'PASAJE'
  if (tipoArchivo.startsWith('DATOS_')) return 'DATOS'
  if (tipoArchivo === 'INFORME_PROTOCOLIZADO') return 'PROTOCOLO'
  if (tipoArchivo === 'CARPETA_ESCANEADA' || tipoArchivo === 'DOCUMENTACION_ADICIONAL') return 'PLANILLAS'
  if (tipoArchivo.startsWith('INFORME_TECNICO')) return 'INFORME_OFI'
  return 'VARIOS'
}

async function loadMarea() {
  try {
    const id = route.params.id as string
    const [data, buques, pesquerias, artes, obsCatalog] = await Promise.all([
      mareasService.getById(id),
      catalogosService.getBuques(),
      catalogosService.getPesquerias(),
      catalogosService.getArtesPesca(),
      catalogosService.getObservadores()
    ])

    buqueOptions.value = buques.map(b => ({ value: b.id, label: b.nombreBuque }))
    pesqueriaOptions.value = pesquerias.map(p => ({ value: p.id, label: p.nombre }))
    arteOptions.value = artes.map(a => ({ value: a.id, label: a.nombre }))
    observadorCatalog.value = obsCatalog
    originalObservadorPrincipalId.value = data.observadorPrincipalId

    const etapaPrincipal = data.etapas?.find((e: any) => e.nroEtapa === 1) || data.etapas?.[0]

    marea.value = {
      id: data.id,
      anio_marea: data.anioMarea,
      nro_marea: data.nroMarea,
      id_buque: data.buqueId,
      id_pesqueria: data.pesqueriaId || '',
      puertoBaseId: data.buque?.puertoBaseId,
      id_arte_principal: data.artePrincipalId || '',
      fecha_zarpada_estimada: data.fechaZarpadaEstimada,
      observaciones: data.observaciones || '',
      activo: data.activo ?? true,
      tipo_marea: data.tipoMarea || TipoMarea.MC,
      dias_estimados: data.diasEstimados ?? null,
      dias_zona_austral: data.diasZonaAustral ?? null,
      tipo_calculo_zona_austral: data.tipoCalculoZonaAustral || 'AUTOMATICO',
      estado_nombre: data.estadoActual?.nombre || '',
      estado_codigo: data.estadoActual?.codigo || '',
      estado_id: data.estadoActual?.codigo || '',
      fecha_creacion: data.fechaCreacion,
      fecha_ultima_actualizacion: data.fechaUltimaActualizacion,

      fecha_inicio_observador: data.fechaInicioObservador,
      inicio_validado: data.inicioValidado ?? false,
      fecha_fin_observador: data.fechaFinObservador,
      fin_validado: data.finValidado ?? false,
      nro_protocolizacion: data.nroProtocolizacion ?? null,
      anio_protocolizacion: data.anioProtocolizacion ?? null,
      fecha_protocolizacion: data.fechaProtocolizacion,
      observador_principal_id: data.observadorPrincipalId,
      responsable_correccion: 'N/D',
      buque_nombre: data.buque?.nombreBuque || 'N/D',
      observador_nombre: data.observadorPrincipal ? `${data.observadorPrincipal.apellido}, ${data.observadorPrincipal.nombre}` : 'Sin asignar'
    }

    const p = await catalogosService.getPuertos()
    puertos.value = p

    const rawEtapas = data.etapas || data.marea?.etapas || []
    etapas.value = rawEtapas.map((e: any) => ({
      id: e.id,
      nroEtapa: e.nroEtapa,
      puertoZarpadaId: e.puertoZarpadaId,
      puertoArriboId: e.puertoArriboId,
      fechaZarpada: e.fechaZarpada,
      fechaArribo: e.fechaArribo,
      tipoEtapa: e.tipoEtapa,
      observaciones: e.observaciones || '',
      pesqueriaId: e.pesqueriaId,
      metadata: e.metadata,
      observadores: e.observadores?.map((rel: any) => ({
        id: rel.id,
        etapaId: rel.etapaId || e.id,
        observadorId: rel.observadorId || rel.observador?.id,
        rol: rel.rol,
        esDesignado: rel.esDesignado,
        observador: rel.observador ? {
          id: rel.observador.id,
          nombre: rel.observador.nombre,
          apellido: rel.observador.apellido
        } : undefined
      })) || []
    }))

    const observadoresMap = new Map<string, any>()
    data.etapas?.forEach((etapa: any) => {
      etapa.observadores?.forEach((rel: any) => {
        const observador = rel.observador
        if (!observador) return
        const key = `${observador.id}-${rel.rol}`
        if (observadoresMap.has(key)) return
        const nombre = observador.nombre || ''
        const apellido = observador.apellido || ''
        observadoresMap.set(key, {
          id: observador.id,
          nombre,
          apellido,
          iniciales: `${nombre[0] || ''}${apellido[0] || ''}`.toUpperCase(),
          rol: rel.rol,
          codigo: observador.codigoInterno,
          inicio: formatDate(marea.value.fecha_inicio_observador),
          fin: formatDate(marea.value.fecha_fin_observador),
          es_designado: rel.esDesignado ?? true
        })
      })
    })
    observadores.value = Array.from(observadoresMap.values())

    movimientos.value = data.movimientos?.map((mov: any) => ({
      id: mov.id,
      evento: mov.tipoEvento,
      usuario: mov.usuario?.fullName || 'Sistema',
      fecha: formatDateTime(mov.fechaHora),
      detalle: mov.detalle,
      comentarios: mov.comentarios,
      estado_desde: mov.estadoDesde?.nombre || null,
      estado_hasta: mov.estadoHasta?.nombre || null,
      cantidad_muestras_otolitos: mov.cantidadMuestrasOtolitos || null
    })) || []

    archivos.value = data.archivos?.map((file: any) => ({
      id: file.id,
      categoria: resolveArchivoCategoria(file.tipoArchivo),
      nombre: file.descripcion || getFileName(file.rutaArchivo),
      formato: file.formato || getFileExtension(file.rutaArchivo),
      fecha: formatDate(file.fechaSubida),
      tipo_archivo: file.tipoArchivo,
      version: file.version
    })) || []

    if (marea.value.tipo_calculo_zona_austral === 'AUTOMATICO' && !esPrincipalMonotributista.value) {
      loadZonaAustralData();
    }
    loadFrancosData();

  } catch (e) {
    console.error('Error loading Marea', e)
  }
}

async function loadZonaAustralData() {
  if (!marea.value.id) return;
  loadingZonaAustral.value = true;
  try {
    const result = await mareasService.getZonaAustralDays(marea.value.id);
    zonaAustralData.value = result;

    // Al presionar recalcular, siempre volvemos al valor técnico y modo automático
    marea.value.dias_zona_austral = result.totalDiasMarea;
    marea.value.tipo_calculo_zona_austral = TipoCalculoZonaAustral.AUTOMATICO;
  } catch (e) {
    console.error('Error loading Zona Austral info', e);
    toast.error('No se pudo calcular los días de Zona Austral');
  } finally {
    loadingZonaAustral.value = false;
  }
}

async function loadFrancosData() {
  if (!marea.value.id || typeof mareasService.getFrancosMarea !== 'function') return;
  loadingFrancos.value = true;
  try {
    francosData.value = await mareasService.getFrancosMarea(marea.value.id);
  } catch (e) {
    console.error('Error loading Francos info', e);
  } finally {
    loadingFrancos.value = false;
  }
}

function checkManualMode() {
  const currentVal = marea.value.dias_zona_austral;
  if (zonaAustralData.value) {
    const val = Number(currentVal);
    const calculated = Number(zonaAustralData.value.totalDiasMarea);

    if (val === calculated) {
      marea.value.tipo_calculo_zona_austral = TipoCalculoZonaAustral.AUTOMATICO;
    } else {
      marea.value.tipo_calculo_zona_austral = TipoCalculoZonaAustral.MANUAL;
    }
  } else {
    // Si no hay datos de cálculo cargados, al editar asumimos manual
    marea.value.tipo_calculo_zona_austral = TipoCalculoZonaAustral.MANUAL;
  }
}

function confirmManualValidation(tipo: 'inicio' | 'fin', event: Event) {
  const isChecked = (event.target as HTMLInputElement).checked;
  if (isChecked) {
    validationTipo.value = tipo;
    validationConfirmMessage.value = `¿Está seguro que desea marcar la fecha de ${tipo} como validada de forma manual? Esto suele hacerse automáticamente al cargar los pasajes.`;
    showValidationConfirm.value = true;
  }
}

function handleValidationCancel() {
  showValidationConfirm.value = false;
  if (validationTipo.value === 'inicio') marea.value.inicio_validado = false;
  if (validationTipo.value === 'fin') marea.value.fin_validado = false;
}

function triggerPasajeUpload() {
  pasajeFileInput.value?.click()
}

async function handlePasajeUpload(event: Event) {
  const target = event.target as HTMLInputElement
  const files = target.files
  if (!files || files.length === 0) return

  isUploadingPasaje.value = true
  try {
    await mareasService.uploadPasajes(marea.value.id, Array.from(files))
    toast.success('Pasajes subidos exitosamente. Se ha iniciado el proceso de extracción por IA.')
    await loadMarea()
  } catch (error) {
    toast.error('Ocurrió un error al subir los pasajes.')
  } finally {
    isUploadingPasaje.value = false
    if (pasajeFileInput.value) pasajeFileInput.value.value = ''
  }
}

function confirmDeletePasaje(id: string) {
  pasajeToDelete.value = id
  showDeletePasajeConfirm.value = true
}

async function handleDeletePasaje() {
  if (!pasajeToDelete.value) return
  try {
    await mareasService.deleteArchivo(marea.value.id, pasajeToDelete.value)
    toast.success('Pasaje eliminado correctamente.')
    await loadMarea()
  } catch (error) {
    toast.error('Ocurrió un error al eliminar el pasaje.')
  } finally {
    showDeletePasajeConfirm.value = false
    pasajeToDelete.value = null
  }
}

const displayTitle = computed(() => {
  const tipo = marea.value.tipo_marea === TipoMarea.CI ? 'CI' : 'MC'
  const nro = marea.value.nro_marea || '000'
  const anio = String(marea.value.anio_marea || '').slice(-2)
  return `Marea ${tipo}-${nro}-${anio}`
})

const displayDescription = computed(() => {
  const buque = marea.value.buque_nombre || '...'
  const obs = marea.value.observador_nombre || '...'
  return `Buque: ${buque} • Observador: ${obs}`
})

onMounted(() => {
  loadMarea();
});

const showFinalizarDialog = ref(false);

function openFinalizeDialog() {
  showFinalizarDialog.value = true;
}

async function handleFinalizeMarea(payload: any) {
  try {
    await mareasService.executeAction(marea.value.id, 'REGISTRAR_FINALIZACION', payload);
    showFinalizarDialog.value = false;
    // Refresh marea context
    await loadMarea();
  } catch (e) {
    console.error(e);
    // Handle error notification
  }
}

async function handleEditSuccess() {
  showEditDesignadaDialog.value = false;
  await loadMarea();
}


const getFormatColor = (formato: string) => {
  switch (formato) {
    case 'PDF':
      return 'bg-error/10 text-error'
    case 'DOCX':
      return 'bg-info/10 text-info'
    case 'ZIP':
    case 'DBF':
      return 'bg-warning/10 text-warning'
    default:
      return 'bg-surface-muted text-text-muted'
  }
}

const goBack = () => router.back()
const toNumberOrUndefined = (value: any) => {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

const toIsoStringOrNull = (value: any) => {
  if (value === null || value === undefined || value === '') return null

  // Si es un string de fecha simple (YYYY-MM-DD) sin zona horaria,
  // forzamos que se interprete como local 00:00 para evitar el desfase UTC de JS
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return new Date(y, m - 1, d, 0, 0, 0).toISOString()
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

const saveChanges = async () => {
  try {
    const etapasPayload = etapas.value.map((etapa, index) => ({
      id: etapa.id,
      nroEtapa: etapa.nroEtapa,
      pesqueriaId: etapa.pesqueriaId || undefined,
      puertoZarpadaId: etapa.puertoZarpadaId || undefined,
      puertoArriboId: etapa.puertoArriboId || undefined,
      fechaZarpada: toIsoStringOrNull(etapa.fechaZarpada),
      fechaArribo: toIsoStringOrNull(etapa.fechaArribo),
      tipoEtapa: etapa.tipoEtapa || TipoEtapa.EC,
      observaciones: etapa.observaciones || undefined,
      metadata: etapa.metadata,
      observadores: etapa.observadores?.map((obs: any) => ({
        observadorId: obs.observadorId || obs.observador?.id || obs.id,
        rol: obs.rol,
        esDesignado: obs.esDesignado
      })) || []
    }))

    const toNullIfEmpty = (val: any) => (val === undefined || val === '') ? null : val

    const payload = {
      anioMarea: toNumberOrUndefined(marea.value.anio_marea),
      nroMarea: toNumberOrUndefined(marea.value.nro_marea),
      buqueId: marea.value.id_buque || undefined,
      pesqueriaId: marea.value.id_pesqueria || undefined,
      artePrincipalId: toNullIfEmpty(marea.value.id_arte_principal),
      fechaZarpadaEstimada: toIsoStringOrNull(marea.value.fecha_zarpada_estimada),

      fechaInicioObservador: toIsoStringOrNull(marea.value.fecha_inicio_observador),
      inicioValidado: marea.value.inicio_validado,
      fechaFinObservador: toIsoStringOrNull(marea.value.fecha_fin_observador),
      finValidado: marea.value.fin_validado,
      diasZonaAustral: toNumberOrUndefined(marea.value.dias_zona_austral) === undefined ? null : toNumberOrUndefined(marea.value.dias_zona_austral),
      tipoCalculoZonaAustral: marea.value.tipo_calculo_zona_austral || null,
      nroProtocolizacion: toNumberOrUndefined(marea.value.nro_protocolizacion) === undefined ? null : toNumberOrUndefined(marea.value.nro_protocolizacion),
      anioProtocolizacion: toNumberOrUndefined(marea.value.anio_protocolizacion) === undefined ? null : toNumberOrUndefined(marea.value.anio_protocolizacion),
      fechaProtocolizacion: toIsoStringOrNull(marea.value.fecha_protocolizacion),
      observaciones: marea.value.observaciones || null,
      tipoMarea: marea.value.tipo_marea || undefined,
      diasEstimados: toNumberOrUndefined(marea.value.dias_estimados) === undefined ? null : toNumberOrUndefined(marea.value.dias_estimados),
      observadorPrincipalId: marea.value.observador_principal_id || null,
      activo: marea.value.activo,
      etapas: etapasPayload,
      archivosToDelete: archivosToDelete.value.length > 0 ? archivosToDelete.value : undefined
    }

    let finalPayload: any = payload;
    
    if (archivosToUpload.value.length > 0) {
      finalPayload = new FormData();
      finalPayload.append('payload', JSON.stringify(payload));
      
      archivosToUpload.value.forEach(item => {
        finalPayload.append(`file_${item.categoryId}`, item.file);
      });
    }

    await mareasService.update(marea.value.id, finalPayload)
    toast.success('Los cambios se guardaron correctamente.')
    router.back()
  } catch (error) {
    console.error(error)
    toast.error('No se pudieron guardar los cambios de la marea.')
  }
}

const triggerFileUpload = (categoryId: string) => {
  const el = document.getElementById(`fileUpload_${categoryId}`) as HTMLInputElement;
  if (el) el.click();
}

const handleFileUpload = (event: Event, categoryId: string) => {
  const target = event.target as HTMLInputElement;
  if (target.files && target.files.length > 0) {
    Array.from(target.files).forEach(file => {
      archivosToUpload.value.push({
        file,
        categoryId,
        tempId: `temp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      });
    });
    // Limpiamos el input para permitir subir el mismo archivo nuevamente si se borró
    target.value = '';
  }
}

const getFilesByCategory = (categoryId: string) => {
  // Combinar archivos de BD (que no estén en archivosToDelete) con los archivos pendientes
  const fromDb = archivos.value.filter(a => a.tipo_archivo === categoryId && !archivosToDelete.value.includes(a.id))
  const pending = archivosToUpload.value.filter(a => a.categoryId === categoryId)
  return [...fromDb, ...pending]
}

const handleDeleteFile = (id: string) => {
  if (id.startsWith('temp_')) {
    archivosToUpload.value = archivosToUpload.value.filter(a => a.tempId !== id);
  } else {
    archivosToDelete.value.push(id);
  }
}
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  height: 4px;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: var(--color-gray-200);
  border-radius: 9999px;
}

.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: var(--color-gray-700);
}
</style>
