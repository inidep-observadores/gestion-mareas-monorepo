import { describe, expect, it } from 'vitest'
import { esCondrictio, grupoMerluza } from '../src'

describe('grupos de la planilla de merluza', () => {
  it('separa merluza común, condrictios y otras especies', () => {
    expect(grupoMerluza('7210040101')).toBe('merluza')
    expect(grupoMerluza('7102010201')).toBe('condrictios') // Squalus acanthias
    expect(grupoMerluza('7109010101')).toBe('condrictios') // raya
    expect(grupoMerluza('7113010101')).toBe('condrictios') // pez gallo
    expect(grupoMerluza('7210040102')).toBe('otras') // merluza austral
    expect(grupoMerluza('5139030101')).toBe('otras') // langostino
    expect(esCondrictio('7210000000')).toBe(false)
  })
})
