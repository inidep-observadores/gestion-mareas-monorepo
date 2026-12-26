<template>
    <BaseModal :show="show"
        :title="readOnly ? 'Detalle del Observador' : (isEditing ? 'Editar Observador' : 'Nuevo Observador')"
        @close="closeModal" maxWidth="3xl" variant="default">
        <form v-form-nav @submit.prevent="handleSubmit" class="space-y-6" novalidate>
            <fieldset :disabled="readOnly" class="space-y-6">
                <!-- Sección: Datos Personales -->
                <div class="space-y-4">
                    <h3 class="text-sm font-bold uppercase tracking-widest text-primary border-b border-border pb-2">Datos Personales</h3>
                    
                    <!-- Foto a un costado + campos principales -->
                    <div class="flex flex-col sm:flex-row items-center gap-6">
                        <!-- Foto Preview/Upload -->
                        <div class="flex flex-col items-center shrink-0">
                            <div class="relative group">
                                <div class="w-32 h-32 overflow-hidden rounded-full ring-4 ring-surface-muted bg-surface-muted shadow-inner">
                                    <img :src="getFullImageUrl(previewUrl || form.fotoUrl)" alt="Foto"
                                        class="object-cover w-full h-full"
                                        @error="(e: any) => e.target.src = '/placeholder-avatar.png'" />
                                </div>
                                <div v-if="!readOnly" class="absolute bottom-0 right-0 flex items-center gap-1">
                                    <label
                                        class="p-1.5 bg-primary rounded-full cursor-pointer hover:bg-primary-hover transition-all active:scale-95 shadow-lg text-primary-fg"
                                        title="Cambiar foto">
                                        <input type="file" class="hidden" accept="image/jpeg,image/png,image/webp,image/jpg" @change="handleFileChange" />
                                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24"
                                            stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                        </svg>
                                    </label>
                                    <button
                                        v-if="form.fotoUrl || previewUrl"
                                        type="button"
                                        @click="quitarFoto"
                                        class="p-1.5 bg-error text-white rounded-full hover:bg-error-hover transition-all active:scale-95 shadow-lg"
                                        title="Quitar foto"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                                            <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                            <p v-if="isUploading"
                                class="text-center text-[10px] font-black uppercase tracking-widest text-primary mt-2 animate-pulse">Subiendo y procesando imagen...</p>
                        </div>

                        <!-- Nombre, Apellido, DNI, CUIL -->
                        <div class="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Nombre</label>
                                <input v-model="form.nombre" type="text" required :class="[
                                    'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                    fieldErrors.nombre ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                                ]" />
                                <p v-if="fieldErrors.nombre" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                    fieldErrors.nombre }}</p>
                            </div>
                            <div>
                                <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Apellido</label>
                                <input v-model="form.apellido" type="text" required :class="[
                                    'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                    fieldErrors.apellido ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                                ]" />
                                <p v-if="fieldErrors.apellido" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                    fieldErrors.apellido }}</p>
                            </div>
                            <div>
                                <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">DNI</label>
                                <input v-model="form.dni" type="text" :class="[
                                    'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                    fieldErrors.dni ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                                ]" />
                                <p v-if="fieldErrors.dni" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                    fieldErrors.dni }}</p>
                            </div>
                            <div>
                                <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">CUIL</label>
                                <input v-model="form.cuil" type="text" :class="[
                                    'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                    fieldErrors.cuil ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                                ]" />
                                <p v-if="fieldErrors.cuil" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                    fieldErrors.cuil }}</p>
                            </div>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Sexo</label>
                            <SearchableSelect v-model="form.sexo" :options="sexoOptions"
                                :error="fieldErrors.sexo" placeholder="Seleccione..." />
                            <p v-if="fieldErrors.sexo" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.sexo }}</p>
                        </div>
                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Teléfono Principal</label>
                            <input v-model="form.telefonoPrincipal" type="tel" :class="[
                                'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                fieldErrors.telefonoPrincipal ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                            ]" />
                            <p v-if="fieldErrors.telefonoPrincipal" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.telefonoPrincipal }}</p>
                        </div>
                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Email</label>
                            <input v-model="form.email" type="email" placeholder="email@ejemplo.com" :class="[
                                'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                fieldErrors.email ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                            ]" />
                            <p v-if="fieldErrors.email" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.email }}</p>
                        </div>
                    </div>
                </div>

                <!-- Sección: Datos Laborales y Estado -->
                <div class="space-y-4">
                    <h3 class="text-sm font-bold uppercase tracking-widest text-primary border-b border-border pb-2">Datos Laborales y Estado</h3>
                    
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Nº Legajo</label>
                            <input v-model.number="form.codigoInterno" type="number" required
                                ref="firstInput"
                                :class="[
                                'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                fieldErrors.codigoInterno ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                            ]" />
                            <p v-if="fieldErrors.codigoInterno" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.codigoInterno }}</p>
                        </div>

                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Tipo Observador</label>
                            <SearchableSelect v-model="form.tipoObservador" :options="tipoObservadorOptions"
                                :error="fieldErrors.tipoObservador" placeholder="Seleccione..." />
                            <p v-if="fieldErrors.tipoObservador" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.tipoObservador }}</p>
                        </div>

                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Tipo Contrato</label>
                            <SearchableSelect v-model="form.tipoContrato" :options="tipoContratoOptions"
                                :error="fieldErrors.tipoContrato" placeholder="Seleccione..." />
                            <p v-if="fieldErrors.tipoContrato" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.tipoContrato }}</p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-6 p-4 bg-surface-muted rounded-xl border border-border">
                        <label class="flex items-center text-sm font-medium text-text-muted cursor-pointer select-none group">
                            <div class="relative">
                                <input type="checkbox" v-model="form.eventual" class="sr-only">
                                <div :class="form.eventual ? 'border-primary bg-primary' : 'border-border bg-surface group-hover:border-primary/50'"
                                    class="mr-3 flex h-5 w-5 items-center justify-center rounded-md border-[1.25px] transition-colors">
                                    <span :class="form.eventual ? '' : 'opacity-0'">
                                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11.6666 3.5L5.24992 9.91667L2.33325 7" stroke="white" stroke-width="1.94437" stroke-linecap="round" stroke-linejoin="round" />
                                        </svg>
                                    </span>
                                </div>
                            </div>
                            <span class="transition-colors group-hover:text-text">Eventual</span>
                        </label>

                        <label class="flex items-center text-sm font-medium text-text-muted cursor-pointer select-none group">
                            <div class="relative">
                                <input type="checkbox" v-model="form.activo" class="sr-only">
                                <div :class="form.activo ? 'border-primary bg-primary' : 'bg-surface border-border group-hover:border-primary/50'"
                                    class="mr-3 flex h-5 w-5 items-center justify-center rounded-md border-[1.25px] transition-colors">
                                    <span :class="form.activo ? '' : 'opacity-0'">
                                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11.6666 3.5L5.24992 9.91667L2.33325 7" stroke="white" stroke-width="1.94437" stroke-linecap="round" stroke-linejoin="round" />
                                        </svg>
                                    </span>
                                </div>
                            </div>
                            <span class="transition-colors group-hover:text-text">Activo</span>
                        </label>

                        <label class="flex items-center text-sm font-medium text-text-muted cursor-pointer select-none group">
                            <div class="relative">
                                <input type="checkbox" v-model="form.disponible" class="sr-only">
                                <div :class="form.disponible ? 'border-primary bg-primary' : 'border-border bg-surface group-hover:border-primary/50'"
                                    class="mr-3 flex h-5 w-5 items-center justify-center rounded-md border-[1.25px] transition-colors">
                                    <span :class="form.disponible ? '' : 'opacity-0'">
                                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11.6666 3.5L5.24992 9.91667L2.33325 7" stroke="white" stroke-width="1.94437" stroke-linecap="round" stroke-linejoin="round" />
                                        </svg>
                                    </span>
                                </div>
                            </div>
                            <span class="transition-colors group-hover:text-text">Disponible</span>
                        </label>

                        <label class="flex items-center text-sm font-medium text-text-muted cursor-pointer select-none group">
                            <div class="relative">
                                <input type="checkbox" v-model="form.conImpedimento" class="sr-only">
                                <div :class="form.conImpedimento ? 'border-primary bg-primary' : 'border-border bg-surface group-hover:border-primary/50'"
                                    class="mr-3 flex h-5 w-5 items-center justify-center rounded-md border-[1.25px] transition-colors">
                                    <span :class="form.conImpedimento ? '' : 'opacity-0'">
                                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M11.6666 3.5L5.24992 9.91667L2.33325 7" stroke="white" stroke-width="1.94437" stroke-linecap="round" stroke-linejoin="round" />
                                        </svg>
                                    </span>
                                </div>
                            </div>
                            <span class="transition-colors group-hover:text-text">Con Impedimento</span>
                        </label>
                    </div>

                    <div v-if="form.conImpedimento" class="animate-in fade-in slide-in-from-top-2 duration-300">
                        <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Motivo Impedimento</label>
                        <input v-model="form.motivoImpedimento" type="text" :required="form.conImpedimento"
                            placeholder="Describa el motivo (licencia, etc.)..." :class="[
                                'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                fieldErrors.motivoImpedimento ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                            ]" />
                        <p v-if="fieldErrors.motivoImpedimento" class="text-[10px] text-error font-bold uppercase mt-1">{{
                            fieldErrors.motivoImpedimento }}</p>
                    </div>

                    <div>
                        <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Observaciones</label>
                        <textarea v-model="form.observaciones" rows="3"
                            class="w-full rounded-lg border border-border bg-surface px-4 py-2.5 text-sm text-text shadow-theme-xs placeholder:text-text-muted/40 focus:border-primary focus:outline-hidden focus:ring-3 focus:ring-primary/10 transition-all font-sans"></textarea>
                    </div>
                </div>

                <!-- Sección: Documentación de Embarque -->
                <div class="space-y-4">
                    <div class="flex items-center justify-between border-b border-border pb-2">
                        <h3 class="text-sm font-bold uppercase tracking-widest text-primary">Documentación de Embarque</h3>
                        <span v-if="form.fechaActualizacionDocumentacion" class="text-[11px] text-text-muted font-medium">
                            Última actualización: {{ formatDateTimeUI(form.fechaActualizacionDocumentacion) }}
                        </span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Nº Cédula de Embarque</label>
                            <input v-model.number="form.numeroCedula" type="number" placeholder="Ej: 123456" :class="[
                                'h-11 w-full rounded-lg border bg-surface px-4 py-2.5 text-sm transition-all outline-none',
                                fieldErrors.numeroCedula ? 'border-error bg-error/5' : 'border-border focus:border-primary focus:ring-3 focus:ring-primary/10'
                            ]" />
                            <p v-if="fieldErrors.numeroCedula" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.numeroCedula }}</p>
                        </div>

                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Vencimiento Cédula</label>
                            <DatePicker 
                                v-model="form.vencimientoCedula" 
                                :disabled="readOnly"
                                :error="fieldErrors.vencimientoCedula"
                            />
                            <p v-if="fieldErrors.vencimientoCedula" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.vencimientoCedula }}</p>
                        </div>

                        <div>
                            <label class="block text-xs font-black uppercase tracking-widest text-text-muted mb-1.5">Vencimiento Apto Médico</label>
                            <DatePicker 
                                v-model="form.vencimientoAptoMedico" 
                                :disabled="readOnly"
                                :error="fieldErrors.vencimientoAptoMedico"
                            />
                            <p v-if="fieldErrors.vencimientoAptoMedico" class="text-[10px] text-error font-bold uppercase mt-1">{{
                                fieldErrors.vencimientoAptoMedico }}</p>
                        </div>
                    </div>
                </div>
            </fieldset>

            <div class="mt-8 flex flex-col-reverse sm:grid sm:grid-cols-2 sm:gap-3">
                <button type="button" :class="[
                    'mt-3 flex items-center justify-center w-full px-4 py-3 text-xs font-black uppercase tracking-widest transition-all rounded-lg shadow-theme-xs active:scale-95 sm:mt-0',
                    readOnly
                        ? 'bg-primary text-primary-fg hover:bg-primary-hover sm:col-span-2'
                        : 'text-text-muted bg-surface border border-border hover:bg-surface-muted hover:text-text sm:col-start-1'
                ]" @click="closeModal">
                    {{ readOnly ? 'Cerrar' : 'Cancelar' }}
                </button>
                <button v-if="!readOnly" type="submit"
                    data-allow-enter
                    class="flex items-center justify-center w-full px-4 py-3 text-xs font-black uppercase tracking-widest text-primary-fg transition-all rounded-lg bg-primary shadow-lg shadow-primary/20 hover:bg-primary-hover active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed sm:col-start-2"
                    :disabled="isSaving || isUploading">
                    <span v-if="isSaving"
                        class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></span>
                    {{ isSaving ? 'Guardando...' : 'Guardar' }}
                </button>
            </div>
        </form>
    </BaseModal>
</template>

<script setup lang="ts">
import { ref, watch, computed, nextTick } from 'vue'
import type { Observador } from '../interfaces/observador.interface'
import { getFullImageUrl } from '@/helpers/image.helper'
import observadoresApi from '../services/observadores.service'
import { toast } from 'vue-sonner'
import BaseModal from '@/components/common/BaseModal.vue'
import SearchableSelect from '@/components/common/SearchableSelect.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import { formatDateTimeUI } from '@/utils/date.utils'
import { TIPO_OBSERVADOR, TIPO_CONTRATO, SEXO } from '../constants/observador.constants'

const props = defineProps<{
    show: boolean
    observador?: Observador | null
    isSaving?: boolean
    readOnly?: boolean
}>()

const tipoObservadorOptions = computed(() => TIPO_OBSERVADOR.map(t => ({ value: t.id, label: t.name })))
const tipoContratoOptions = computed(() => TIPO_CONTRATO.map(t => ({ value: t.id, label: t.name })))
const sexoOptions = computed(() => SEXO.map(t => ({ value: t.id, label: t.name })))

const emit = defineEmits(['close', 'save'])

const isEditing = computed(() => !!props.observador)
const previewUrl = ref('')
const selectedFotoFile = ref<File | null>(null)
const isUploading = ref(false)
const fieldErrors = ref<Record<string, string>>({})

const initialForm = {
    codigoInterno: null as number | null,
    nombre: '',
    apellido: '',
    email: '',
    tipoObservador: 'OBSERVADOR',
    tipoContrato: 'LEY MARCO',
    sexo: 'Masculino' as 'Masculino' | 'Femenino',
    eventual: false,
    activo: true,
    disponible: true,
    conImpedimento: false,
    motivoImpedimento: '',
    dni: '',
    cuil: '',
    telefonoPrincipal: '',
    fotoUrl: undefined as string | undefined,
    observaciones: '',
    numeroCedula: null as number | null,
    vencimientoCedula: null as string | null,
    vencimientoAptoMedico: null as string | null,
    fechaActualizacionDocumentacion: null as string | null,
}

const form = ref({ ...initialForm })
const firstInput = ref<HTMLInputElement | null>(null)

watch(
    () => props.observador,
    (newObservador) => {
        if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
        previewUrl.value = ''
        selectedFotoFile.value = null
        fieldErrors.value = {}
        if (newObservador) {
            form.value = {
                codigoInterno: newObservador.codigoInterno,
                nombre: newObservador.nombre,
                apellido: newObservador.apellido,
                email: newObservador.email || '',
                tipoObservador: newObservador.tipoObservador,
                tipoContrato: newObservador.tipoContrato,
                sexo: newObservador.sexo || 'Masculino',
                eventual: newObservador.eventual ?? false,
                activo: newObservador.activo,
                disponible: newObservador.disponible,
                conImpedimento: newObservador.conImpedimento ?? false,
                motivoImpedimento: newObservador.motivoImpedimento || '',
                dni: newObservador.dni || '',
                cuil: newObservador.cuil || '',
                telefonoPrincipal: newObservador.telefonoPrincipal || '',
                fotoUrl: newObservador.fotoUrl,
                observaciones: newObservador.observaciones || '',
                numeroCedula: newObservador.numeroCedula ?? null,
                vencimientoCedula: newObservador.vencimientoCedula || null,
                vencimientoAptoMedico: newObservador.vencimientoAptoMedico || null,
                fechaActualizacionDocumentacion: newObservador.fechaActualizacionDocumentacion || null,
            }
        } else {
            form.value = { ...initialForm }
        }

        if (props.show) {
            nextTick(() => {
                firstInput.value?.focus()
            })
        }
    },
    { immediate: true }
)

watch(() => props.show, (val) => {
    if (val) {
        nextTick(() => {
            firstInput.value?.focus()
        })
    }
})

// Mutual exclusivity logic
watch(() => form.value.disponible, (val) => {
    if (val && form.value.conImpedimento) {
        form.value.conImpedimento = false
    }
})

watch(() => form.value.conImpedimento, (val) => {
    if (val && form.value.disponible) {
        form.value.disponible = false
    }
})

const closeModal = () => {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
    selectedFotoFile.value = null
    fieldErrors.value = {}
    emit('close')
}

const handleFileChange = (event: Event) => {
    const target = event.target as HTMLInputElement
    if (target.files && target.files[0]) {
        const file = target.files[0]
        if (!file.type.startsWith('image/')) {
            toast.error('Por favor seleccione un archivo de imagen válido')
            return
        }

        if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
        previewUrl.value = URL.createObjectURL(file)
        selectedFotoFile.value = file
    }
}

const quitarFoto = () => {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
    selectedFotoFile.value = null
    form.value.fotoUrl = ''
}

const validate = () => {
    fieldErrors.value = {}
    let isValid = true

    if (!form.value.codigoInterno) {
        fieldErrors.value.codigoInterno = 'El código interno es obligatorio'
        isValid = false
    }

    if (!form.value.nombre) {
        fieldErrors.value.nombre = 'El nombre es obligatorio'
        isValid = false
    }

    if (!form.value.apellido) {
        fieldErrors.value.apellido = 'El apellido es obligatorio'
        isValid = false
    }

    if (form.value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.value.email)) {
        fieldErrors.value.email = 'El formato del email no es válido'
        isValid = false
    }

    if (form.value.conImpedimento && !form.value.motivoImpedimento) {
        fieldErrors.value.motivoImpedimento = 'El motivo de impedimento es obligatorio'
        isValid = false
    }

    return isValid
}

const handleSubmit = async () => {
    if (!validate()) {
        toast.error('Por favor, revise los errores en el formulario')
        return
    }

    if (selectedFotoFile.value) {
        isUploading.value = true
        try {
            const url = await observadoresApi.uploadFoto(selectedFotoFile.value)
            form.value.fotoUrl = url
        } catch (error) {
            toast.error('Error al subir y procesar la foto de perfil')
            isUploading.value = false
            return
        } finally {
            isUploading.value = false
        }
    }

    const { fechaActualizacionDocumentacion, ...payloadData } = form.value
    const data: any = { ...payloadData, id: props.observador?.id }
    
    // Set empty strings or undefined to null for optional string fields
    const optionalStringFields = ['email', 'dni', 'cuil', 'telefonoPrincipal', 'motivoImpedimento'];
    optionalStringFields.forEach(field => {
        if (data[field] && typeof data[field] === 'string' && (data[field] as string).trim() === '') {
            data[field] = null;
        } else if (data[field] === '') {
            data[field] = null;
        }
    });

    // Normalizar campos de documentación de embarque para permitir nulos explícitos
    if (data.numeroCedula === '' || data.numeroCedula === undefined || Number.isNaN(data.numeroCedula)) {
        data.numeroCedula = null;
    }
    if (data.vencimientoCedula === '' || data.vencimientoCedula === undefined) {
        data.vencimientoCedula = null;
    }
    if (data.vencimientoAptoMedico === '' || data.vencimientoAptoMedico === undefined) {
        data.vencimientoAptoMedico = null;
    }

    emit('save', data)
}
</script>
