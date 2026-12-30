<template>
  <aside :class="[
    'fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-surface text-text h-screen transition-all duration-300 ease-in-out z-50 border-r border-border',
    {
      'lg:w-[18.125rem]': isExpanded || isMobileOpen || isHovered,
      'lg:w-[5.625rem]': !isExpanded && !isHovered,
      'translate-x-0 w-[18.125rem]': isMobileOpen,
      '-translate-x-full': !isMobileOpen,
      'lg:translate-x-0': true,
    },
  ]" @mouseenter="!isExpanded && (isHovered = true)" @mouseleave="isHovered = false">
    <div :class="[
      'py-8 flex items-center gap-3',
      !isExpanded && !isHovered ? 'lg:justify-center' : 'justify-start',
    ]">
      <router-link :to="{ name: 'Dashboard' }" class="flex items-center gap-3">
        <SigmaLogo width="40px" :animated="true" theme="auto" />
        <div v-if="isExpanded || isHovered || isMobileOpen" class="flex flex-col">
          <span class="text-xl font-black tracking-wider text-text leading-tight">SIGMA</span>
          <span class="text-[10px] font-semibold uppercase tracking-wider text-text-muted leading-tight">Gestión de Mareas</span>
        </div>
      </router-link>
    </div>

    <!-- Year Selector -->
    <OperatingYearSelector />
    <div class="flex flex-col flex-1 overflow-y-auto duration-300 ease-linear custom-scrollbar">
      <nav class="mb-6" @click="closeMobileSidebar">
        <div class="flex flex-col gap-4">
          <div v-for="(menuGroup, groupIndex) in navigationGroups" :key="groupIndex">
            <h2 :class="[
              'mb-4 text-xs uppercase flex leading-5 text-text-muted',
              !isExpanded && !isHovered ? 'lg:justify-center' : 'justify-start',
            ]">
              <template v-if="isExpanded || isHovered || isMobileOpen">
                {{ menuGroup.title }}
              </template>
              <HorizontalDots v-else />
            </h2>
            <ul class="flex flex-col gap-4">
              <template v-for="item in menuGroup.items" :key="item.name">
                <li v-if="item.show !== false">
                  <router-link :to="item.to" :class="[
                    'menu-item group',
                    {
                      'menu-item-active': isActive(item),
                      'menu-item-inactive': !isActive(item),
                    },
                  ]">
                    <span :class="[
                      isActive(item) ? 'menu-item-icon-active' : 'menu-item-icon-inactive',
                    ]">
                      <component :is="item.icon" />
                    </span>
                    <span v-if="isExpanded || isHovered || isMobileOpen" class="menu-item-text">{{
                      item.name
                    }}</span>
                  </router-link>
                </li>
              </template>
            </ul>
          </div>
        </div>
      </nav>
    </div>

    <div class="mt-auto py-6 border-t border-border bg-surface">
      <nav @click="closeMobileSidebar">
        <ul class="flex flex-col gap-4">
          <template v-for="item in systemGroups.items" :key="item.name">
            <li v-if="item.show !== false">
              <template v-if="item.name === 'Cerrar Sesión'">
                <button @click="handleItemClick(item, $event)" :class="[
                  'menu-item group w-full text-left',
                  isActive(item) ? 'menu-item-active' : 'menu-item-inactive',
                ]">
                  <span :class="[
                    isActive(item) ? 'menu-item-icon-active' : 'menu-item-icon-inactive',
                  ]">
                    <component :is="item.icon" />
                  </span>
                  <span v-if="isExpanded || isHovered || isMobileOpen" class="menu-item-text">{{
                    item.name
                  }}</span>
                </button>
              </template>
            </li>
          </template>
        </ul>
      </nav>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  HomeIcon,
  LogoutIcon,
  HorizontalDots,
  MailBox,
  LayoutDashboardIcon,
  DocsIcon,
  BarChartIcon,
  CalenderIcon,
  TaskIcon,
  GridIcon,
  MapPinIcon,
  ShieldIcon,
  ShipIcon,
  UserCircleIcon,
  UserGroupIcon,
  HistoryIcon,
  SettingsIcon,
} from '../../icons'
import SigmaLogo from '../brand/SigmaLogo.vue'
import OperatingYearSelector from './OperatingYearSelector.vue'
import { useSidebar } from '@/composables/useSidebar'
import { useAuthStore } from '@/modules/auth/stores/auth.store'
import { useConfigStore } from '@/modules/shared/stores/config.store'

import { ValidRoles } from '@/modules/auth/interfaces/roles.enum'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const configStore = useConfigStore()

const { isExpanded, isMobileOpen, isHovered } = useSidebar()

const closeMobileSidebar = () => {
  if (isMobileOpen.value) {
    isMobileOpen.value = false
  }
}

const isAdmin = computed(() => !!authStore.user?.roles.includes(ValidRoles.admin))
const isCoordinator = computed(() => !!authStore.user?.roles.includes(ValidRoles.coordinador))
const isPlanificador = computed(() => !!authStore.user?.roles.includes(ValidRoles.planificador))
const isTecnico = computed(() => !!authStore.user?.roles.includes(ValidRoles.tecnico))

const navigationGroups = computed(() => {
  const groups = [
    {
      title: 'Menú Principal',
      items: [
        {
          icon: HomeIcon,
          name: 'Centro de Comando',
          to: { name: 'Dashboard' },
          show: true,
        },
      ],
    },
    {
      title: 'Gestión de Mareas',
      items: [
        {
          icon: MailBox,
          name: 'Bandeja de Entrada',
          to: { name: 'MareasInbox' },
          show: true,
        },
        {
          icon: LayoutDashboardIcon,
          name: 'Panel Operativo',
          to: { name: 'MareasDashboard' },
          show: true,
        },
        {
          icon: GridIcon,
          name: 'Flujo de Trabajo',
          to: { name: 'MareasWorkflow' },
          show: true,
        },
        {
          icon: TaskIcon,
          name: 'Validación y Datos',
          to: { name: 'ValidacionDatos' },
          show: isAdmin.value || isCoordinator.value || isTecnico.value,
        },
        {
          icon: DocsIcon,
          name: 'Protocolización',
          to: { name: 'ProtocolizacionMareas' },
          show: isAdmin.value || isCoordinator.value,
        },
        {
          icon: MapPinIcon,
          name: 'Mapa Interactivo',
          to: { name: 'MareasMonitor' }, // Apunta al monitor general de flota
          show: true,
        },
        {
          icon: CalenderIcon,
          name: 'Calendario',
          to: { name: 'MareasCalendar' },
          show: false,  //Lo dejamos desactivado hasta que le encontremos una buena utilidad
        },
        {
          icon: BarChartIcon,
          name: 'Estadísticas',
          to: { name: 'MareasStats' },
          show: isAdmin.value || isCoordinator.value || authStore.user?.roles.includes(ValidRoles.desarrollador),
        },

      ],
    },
  ]

  if (isAdmin.value || isCoordinator.value || authStore.user?.roles.includes(ValidRoles.asistente) || authStore.user?.roles.includes(ValidRoles.tecnico)) {
    groups.push({
      title: 'Gestión administrativa',
      items: [
        {
          icon: ShipIcon,
          name: 'Buques',
          to: { name: 'SistemaBuques' },
          show: true,
        },
        {
          icon: UserCircleIcon,
          name: 'Observadores',
          to: { name: 'SistemaObservadores' },
          show: true,
        },
        {
          icon: UserGroupIcon,
          name: 'Contactos',
          to: { name: 'GestionContactos' },
          show: isAdmin.value || isCoordinator.value || !!authStore.user?.roles.includes(ValidRoles.asistente),
        },
      ],
    })
  }

  if (isAdmin.value || isPlanificador.value) {
    groups.push({
      title: 'Sistema',
      items: [
        {
          icon: TaskIcon,
          name: 'Planificación',
          to: { name: 'PlanificacionDashboard' },
          show: isAdmin.value || isPlanificador.value,
        },
        {
          icon: SettingsIcon,
          name: 'Administración',
          to: { name: 'AdminDashboard' },
          show: isAdmin.value,
        },
      ],
    })
  }

  return groups
})

const systemGroups = computed(() => ({
  title: 'Sistema',
  items: [
    {
      icon: LogoutIcon,
      name: 'Cerrar Sesión',
      to: { name: 'Signin' },
      show: true,
    },
  ],
}))


type MenuItem = { name: string; to?: { name?: string }; path?: string }

const isActive = (item: MenuItem) => {
  if (item.to && 'name' in item.to) {
    return route.name === item.to.name
  }

  if (item.path) {
    return route.path === item.path
  }

  return false
}

const handleItemClick = async (item: MenuItem, event: Event) => {
  if (item.name === 'Cerrar Sesión') {
    event.preventDefault()
    await authStore.logout()
    router.push({ name: 'Signin' })
  }
}

// Refresh current view when operating year changes so dashboards y consultas se recalculen
watch(
  () => route.fullPath,
  () => {
    if (isMobileOpen.value) {
      isMobileOpen.value = false
    }
  }
)

watch(
  () => configStore.selectedYear,
  () => {
    router.go(0)
  }
)
</script>
