import { createRouter, createWebHistory } from 'vue-router'
import { ValidRoles } from '@/modules/auth/interfaces/roles.enum'

import BandejaView from '@/modules/mareas/views/BandejaView.vue'
import PanelOperativoView from '@/modules/mareas/views/PanelOperativoView.vue'
import FlujoMareasView from '@/modules/mareas/views/FlujoMareasView.vue'
import EstadisticasView from '@/modules/mareas/views/EstadisticasView.vue'
import CalendarioView from '@/modules/mareas/views/CalendarioView.vue'
import MareaDetalleView from '@/modules/mareas/views/MareaDetalleView.vue'
import MareaOperativaDetalleView from '@/modules/mareas/views/MareaOperativaDetalleView.vue'
import NuevaMareaView from '@/modules/mareas/views/NuevaMareaView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    return savedPosition || { left: 0, top: 0 }
  },
  routes: [
    {
      path: '/',
      name: 'Landing',
      component: () => import('@/modules/landing/views/LandingView.vue'),
      meta: {
        title: 'Bienvenido',
        requiresAuth: false,
        guestOnly: true,
      },
    },
    {
      path: '/dashboard',
      name: 'Dashboard',
      component: () => import('@/modules/dashboard/views/DashboardView.vue'),
      meta: {
        title: 'Centro de Comando',
        requiresAuth: true,
      },
    },
    {
      path: '/signin',
      name: 'Signin',
      component: () => import('@/modules/auth/views/LoginView.vue'),
      meta: {
        title: 'Iniciar Sesión',
        guestOnly: true,
      },
    },
    {
      path: '/signup',
      name: 'Signup',
      component: () => import('@/modules/auth/views/RegisterView.vue'),
      meta: {
        title: 'Crear Cuenta',
        guestOnly: true,
      },
    },
    {
      path: '/forgot-password',
      name: 'ForgotPassword',
      component: () => import('@/modules/auth/views/ForgotPasswordView.vue'),
      meta: {
        title: 'Recuperar Contraseña',
        guestOnly: true,
      },
    },
    {
      path: '/reset-password',
      name: 'ResetPassword',
      component: () => import('@/modules/auth/views/ResetPasswordView.vue'),
      meta: {
        title: 'Restablecer Contraseña',
        guestOnly: true,
      },
    },
    {
      path: '/terms',
      name: 'Terms',
      component: () => import('@/modules/auth/views/TermsView.vue'),
      meta: {
        title: 'Términos y Condiciones',
        requiresAuth: false,
      },
    },
    {
      path: '/privacy',
      name: 'Privacy',
      component: () => import('@/modules/auth/views/PrivacyView.vue'),
      meta: {
        title: 'Política de Privacidad',
        requiresAuth: false,
      },
    },
    {
      path: '/profile',
      name: 'Profile',
      component: () => import('@/modules/auth/views/ProfileView.vue'),
      meta: {
        title: 'Mi Perfil',
        requiresAuth: true,
      },
    },
    // Mareas Module
    {
      path: '/mareas/inbox',
      name: 'MareasInbox',
      component: BandejaView,
      meta: {
        title: 'Bandeja de Entrada',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/dashboard',
      name: 'MareasDashboard',
      component: PanelOperativoView,
      meta: {
        title: 'Panel Operativo',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/nueva',
      name: 'NuevaMarea',
      component: NuevaMareaView,
      meta: {
        title: 'Registrar Nueva Marea',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/workflow',
      name: 'MareasWorkflow',
      component: FlujoMareasView,
      meta: {
        title: 'Flujo de Trabajo',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/detalle/:id',
      name: 'MareaDetalle',
      component: MareaDetalleView,
      meta: {
        title: 'Detalle Técnico de Marea',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/validacion-datos',
      name: 'ValidacionDatos',
      component: () => import('@/modules/datos-marea/views/ValidacionDatosView.vue'),
      meta: {
        title: 'Validación y Datos de Marea',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.tecnico]
      },
    },
    {
      path: '/mareas/validacion-datos/lote/:loteId',
      name: 'CorreccionLote',
      component: () => import('@/modules/datos-marea/views/CorreccionLoteView.vue'),
      meta: {
        title: 'Corrección de Datos de Marea',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.tecnico]
      },
    },
    {
      path: '/mareas/protocolizacion',
      name: 'ProtocolizacionMareas',
      component: () => import('@/modules/mareas/views/ProtocolizacionView.vue'),
      meta: {
        title: 'Gestión de Protocolización',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador]
      },
    },
    {
      path: '/mareas/operativa/:id',
      name: 'MareaOperativaDetalle',
      component: MareaOperativaDetalleView,
      meta: {
        title: 'Resumen Operativo',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/editar/:id',
      name: 'EditarMarea',
      component: () => import('@/modules/mareas/views/EditarMareaView.vue'),
      meta: {
        title: 'Editar Marea',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/calendar',
      name: 'MareasCalendar',
      component: CalendarioView,
      meta: {
        title: 'Calendario de Mareas',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/stats',
      name: 'MareasStats',
      component: EstadisticasView,
      meta: {
        title: 'Estadísticas Anuales',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.desarrollador],
      },
    },
    {
      path: '/mareas/monitor',
      name: 'MareasMonitor',
      component: () => import('@/modules/monitor/views/MonitorSeguimientoView.vue'),
      meta: {
        title: 'Mapa interactivo de Flota',
        requiresAuth: true,
      },
    },
    {
      path: '/mareas/monitor/marea/:mareaId',
      name: 'MareaTrajectory',
      component: () => import('@/modules/monitor/views/MonitorSeguimientoView.vue'),
      meta: {
        title: 'Seguimiento de Marea',
        requiresAuth: true,
      },
    },
    // Planificacion Module
    {
      path: '/planificacion',
      redirect: '/planificacion/dashboard',
    },
    {
      path: '/planificacion/dashboard',
      name: 'PlanificacionDashboard',
      component: () => import('@/modules/planificacion/views/PlanificacionHomeView.vue'),
      meta: {
        title: 'Panel de Planificación',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.planificador],
      },
    },
    {
      path: '/planificacion/requerimientos',
      name: 'PlanificacionRequerimientos',
      component: () => import('@/modules/planificacion/views/RequerimientosCoberturaView.vue'),
      meta: {
        title: 'Requerimientos de Cobertura',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.planificador],
      },
    },
    {
      path: '/planificacion/experiencia-observadores',
      name: 'MatrizExperiencia',
      component: () => import('@/modules/planificacion/views/MatrizExperienciaView.vue'),
      meta: {
        title: 'Matriz de Experiencia',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.planificador],
      },
    },
    {
      path: '/planificacion/simulador',
      name: 'SimuladorCobertura',
      component: () => import('@/modules/planificacion/views/SimuladorCoberturaView.vue'),
      meta: {
        title: 'Simulador de Cobertura',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.planificador],
      },
    },
    // Admin Module
    {
      path: '/admin',
      redirect: '/admin/dashboard',
    },
    {
      path: '/admin/dashboard',
      name: 'AdminDashboard',
      component: () => import('@/modules/admin/views/AdminHomeView.vue'),
      meta: {
        title: 'Panel de Administración',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/users',
      name: 'AdminUsers',
      component: () => import('@/modules/admin/views/UsersView.vue'),
      meta: {
        title: 'Gestión de Usuarios',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/sistema/observadores',
      redirect: '/sistema/observadores/dashboard',
    },
    {
      path: '/sistema/observadores/dashboard',
      name: 'SistemaObservadores',
      component: () => import('@/modules/admin/views/ObservadoresDashboardView.vue'),
      meta: {
        title: 'Dashboard de Observadores',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/lista',
      name: 'SistemaObservadoresLista',
      component: () => import('@/modules/admin/views/ObservadoresView.vue'),
      meta: {
        title: 'Lista de Observadores',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/presentismo',
      name: 'SistemaObservadoresPresentismo',
      component: () => import('@/modules/admin/views/PresentismoMatrizView.vue'),
      meta: {
        title: 'Presentismo de Observadores',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/francos',
      name: 'SistemaObservadoresFrancos',
      component: () => import('@/modules/admin/views/ObservadoresFrancosView.vue'),
      meta: {
        title: 'Francos de Observadores',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/disponibilidad',
      name: 'SistemaObservadoresDisponibilidad',
      component: () => import('@/modules/admin/views/ObservadoresDisponibilidadView.vue'),
      meta: {
        title: 'Disponibilidad de Observadores',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/feriados',
      name: 'SistemaObservadoresFeriados',
      component: () => import('@/modules/admin/views/ObservadoresFeriadosView.vue'),
      meta: {
        title: 'Feriados nacionales y locales',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/observadores/novedades',
      name: 'SistemaObservadoresNovedades',
      component: () => import('@/modules/admin/views/ObservadoresNovedadesView.vue'),
      meta: {
        title: 'Gestión de Novedades',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/buques',
      name: 'SistemaBuques',
      component: () => import('@/modules/admin/views/BuquesView.vue'),
      meta: {
        title: 'Gestión de Buques',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente, ValidRoles.tecnico],
      },
    },
    {
      path: '/sistema/contactos',
      name: 'GestionContactos',
      component: () => import('@/modules/contactos/views/ContactosView.vue'),
      meta: {
        title: 'Gestión de Contactos',
        requiresAuth: true,
        roles: [ValidRoles.admin, ValidRoles.coordinador, ValidRoles.asistente],
      },
    },
    {
      path: '/admin/transiciones-estado',
      name: 'AdminTransicionesEstado',
      component: () => import('@/modules/admin/views/TransicionesEstadoView.vue'),
      meta: {
        title: 'Transiciones de Estado de Mareas',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/error-logs',
      name: 'AdminErrorLogs',
      component: () => import('@/modules/admin/views/ErrorLogsView.vue'),
      meta: {
        title: 'Auditoría de Errores',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/audit',
      name: 'AdminAudit',
      component: () => import('@/modules/admin/views/AuditLogsView.vue'),
      meta: {
        title: 'Centro de Auditoría',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/backup',
      name: 'AdminBackup',
      component: () => import('@/modules/admin/views/BackupView.vue'),
      meta: {
        title: 'Copia de Seguridad',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/data-export',
      name: 'AdminDataExport',
      component: () => import('@/modules/admin/views/DataExportView.vue'),
      meta: {
        title: 'Portabilidad de Datos',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/import-access',
      name: 'AdminImportAccess',
      component: () => import('@/modules/admin/views/ImportAccessView.vue'),
      meta: {
        title: 'Importación Access',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/jobs',
      name: 'AdminJobs',
      component: () => import('@/modules/admin/views/JobQueueView.vue'),
      meta: {
        title: 'Gestión de Tareas',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/alerts-log',
      name: 'AdminAlertsLog',
      component: () => import('@/modules/admin/views/AlertsLogView.vue'),
      meta: {
        title: 'Gestión y Auditoría de Alertas',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/pna-sync',
      name: 'AdminPnaSync',
      component: () => import('@/modules/admin/views/PnaSyncDashboardView.vue'),
      meta: {
        title: 'Configuracion de Sincronización PNA',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/novedades-sync',
      name: 'AdminNovedadesSync',
      component: () => import('@/modules/admin/views/NovedadesSyncDashboardView.vue'),
      meta: {
        title: 'Sincronización Novedades',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    {
      path: '/admin/novedades-email-logs',
      name: 'AdminNovedadesEmailLogs',
      component: () => import('@/modules/admin/views/NovedadesEmailLogsView.vue'),
      meta: {
        title: 'Auditoría Procesamiento de Correos',
        requiresAuth: true,
        roles: [ValidRoles.admin],
      },
    },
    // 404 No encontrado
    {
      path: '/error-servidor',
      name: 'ServerError',
      component: () => import('@/modules/common/views/ServerErrorView.vue'),
      meta: {
        title: 'Error del Servidor',
        guestOnly: false,
        requiresAuth: false
      }
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('@/modules/common/views/NotFoundView.vue'),
      meta: {
        title: 'Página no encontrada',
        guestOnly: false, // Accessible by everyone
        requiresAuth: false
      }
    },
    {
      path: '/unauthorized',
      name: 'Unauthorized',
      component: () => import('@/modules/auth/views/UnauthorizedView.vue'),
      meta: {
        title: 'Acceso Restringido',
        requiresAuth: true
      }
    },
    {
      path: '/preferences',
      name: 'Preferences',
      component: () => import('@/modules/shared/views/PreferencesView.vue'),
      meta: {
        title: 'Preferencias de Diseño',
        requiresAuth: true,
      },
    },
    {
      path: '/ui-demo',
      name: 'UIDemo',
      component: () => import('@/modules/shared/views/UIDemoView.vue'),
      meta: {
        title: 'Guía de Estilos',
        requiresAuth: true,
      },
    },
  ],
})

import { useAuthStore } from '@/modules/auth/stores/auth.store'
import { useBusinessRulesStore } from '@/modules/shared/stores/business-rules.store'
import auditApi from '@/modules/admin/services/audit.service'

/**
 * Gestión de ID de Sesión para Auditoría de Navegación
 */
const getSessionId = () => {
  let sessionId = sessionStorage.getItem('audit_session_id');
  if (!sessionId) {
    sessionId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    sessionStorage.setItem('audit_session_id', sessionId);
  }
  return sessionId;
};

router.beforeEach(async (to, from, next) => {
  document.title = `${to.meta.title} | SIGMA - INIDEP`

  const authStore = useAuthStore()
  const businessRulesStore = useBusinessRulesStore()

  if (businessRulesStore.failed && to.name !== 'ServerError') {
    return next({ name: 'ServerError' })
  }
  await authStore.whenReady() // Wait for bootstrap

  const isAuthenticated = authStore.isAuthenticated

  // 1. Check for Guest Only (e.g. Login page, Landing page)
  if (to.meta.guestOnly && isAuthenticated) {
    return next({ name: 'Dashboard' })
  }

  // 2. Check for Requires Auth
  if (to.meta.requiresAuth && !isAuthenticated) {
    return next({ name: 'Signin', query: { redirect: to.fullPath } })
  }

  // 3. User with 'invitado' role must be trapped in '/unauthorized'
  const isGuest = authStore.user?.roles?.includes(ValidRoles.invitado)
  if (isAuthenticated && isGuest && to.name !== 'Unauthorized') {
    return next({ name: 'Unauthorized' })
  }

  // 4. Check for Roles (Regular role authorization)
  if (to.meta.roles) {
    const roles = to.meta.roles as ValidRoles[]
    const userRoles = authStore.user?.roles || []
    const hasRole = roles.some(role => userRoles.includes(role))

    if (!hasRole) {
      // Redirect to home if not authorized
      return next({ name: 'Dashboard' })
    }
  }

  // 5. Default
  next()
})

router.afterEach((to, from) => {
  const authStore = useAuthStore()
  if (authStore.isAuthenticated) {
    // Registramos la navegación de forma asíncrona (fire and forget)
    auditApi.logNavigation({
      sessionId: getSessionId(),
      rutaDestino: to.fullPath,
      rutaOrigen: from.fullPath !== '/' ? from.fullPath : undefined,
      parametros: { ...to.params, ...to.query }
    }).catch(err => console.warn('[RouterAudit] Error logging navigation:', err));
  }
})

export default router
