import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { ref } from 'vue'
import OperatingYearSelector from '../OperatingYearSelector.vue'
import { useConfigStore } from '@/modules/shared/stores/config.store'

vi.mock('@/composables/useSidebar', () => ({
  useSidebar: () => ({
    isExpanded: ref(true),
    isHovered: ref(false),
  }),
}))

const ConfirmationDialogStub = {
  template: `
    <div v-if="show" class="confirmation-dialog-stub">
      <span class="dialog-title">{{ title }}</span>
      <span class="dialog-message">{{ message }}</span>
      <button class="confirm-btn" @click="$emit('confirm')">Confirmar</button>
      <button class="cancel-btn" @click="$emit('close')">Cancelar</button>
    </div>
  `,
  props: ['show', 'title', 'message', 'confirmText', 'cancelText'],
  emits: ['confirm', 'close'],
}

describe('OperatingYearSelector.vue', () => {
  const MOCK_CURRENT_YEAR = 2026

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(MOCK_CURRENT_YEAR, 11, 29))
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const mountSelector = (initialYear = MOCK_CURRENT_YEAR) => {
    const wrapper = mount(OperatingYearSelector, {
      global: {
        plugins: [
          createTestingPinia({
            createSpy: vi.fn,
            stubActions: false,
            initialState: {
              config: {
                selectedYear: initialYear,
              },
            },
          }),
        ],
        stubs: {
          CalenderIcon: true,
          ConfirmationDialog: ConfirmationDialogStub,
        },
      },
    })
    const configStore = useConfigStore()
    return { wrapper, configStore }
  }

  it('incluye desde el año siguiente al actual hasta 2024 mostrando solo el número', () => {
    const { wrapper } = mountSelector()
    const options = wrapper.findAll('option').map((o) => ({
      value: Number(o.attributes('value') ?? o.element.value),
      text: o.text().trim(),
    }))

    expect(options).toEqual([
      { value: 2027, text: '2027' },
      { value: 2026, text: '2026' },
      { value: 2025, text: '2025' },
      { value: 2024, text: '2024' },
    ])
  })

  it('cambia directamente el año operativo cuando se selecciona un año menor o igual al actual', async () => {
    const { wrapper, configStore } = mountSelector(2026)
    const select = wrapper.find('select')

    await select.setValue('2025')

    expect(configStore.setSelectedYear).toHaveBeenCalledWith(2025)
    expect(configStore.selectedYear).toBe(2025)
    expect(wrapper.find('.confirmation-dialog-stub').exists()).toBe(false)
  })

  it('muestra diálogo de confirmación al seleccionar el año siguiente sin cambiarlo de inmediato', async () => {
    const { wrapper, configStore } = mountSelector(2026)
    const select = wrapper.find('select')

    await select.setValue('2027')

    expect(configStore.setSelectedYear).not.toHaveBeenCalled()
    expect(configStore.selectedYear).toBe(2026)
    expect((select.element as HTMLSelectElement).value).toBe('2026')
    expect(wrapper.find('.confirmation-dialog-stub').exists()).toBe(true)
    expect(wrapper.find('.dialog-message').text()).toContain('2027')
  })

  it('actualiza el año operativo al confirmar en el diálogo', async () => {
    const { wrapper, configStore } = mountSelector(2026)
    await wrapper.find('select').setValue('2027')

    await wrapper.find('.confirm-btn').trigger('click')

    expect(configStore.setSelectedYear).toHaveBeenCalledWith(2027)
    expect(configStore.selectedYear).toBe(2027)
    expect(wrapper.find('.confirmation-dialog-stub').exists()).toBe(false)
  })

  it('mantiene el año actual y cierra el diálogo al cancelar', async () => {
    const { wrapper, configStore } = mountSelector(2026)
    await wrapper.find('select').setValue('2027')

    await wrapper.find('.cancel-btn').trigger('click')

    expect(configStore.setSelectedYear).not.toHaveBeenCalled()
    expect(configStore.selectedYear).toBe(2026)
    expect(wrapper.find('.confirmation-dialog-stub').exists()).toBe(false)
  })
})
