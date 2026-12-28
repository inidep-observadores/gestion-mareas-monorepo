import { InformeFinalService } from './informe-final.service';

describe('InformeFinalService', () => {
    const servicio = (marea: object | null) =>
        new InformeFinalService({ marea: { findUnique: jest.fn().mockResolvedValue(marea) } } as never);

    it('deja al informe anterior las mareas que no son de arrastre o no tienen datos', async () => {
        for (const marea of [null, { datos: null }, { datos: { tipoArte: 'palangre' } }, { datos: { tipoArte: 'poteras' } }]) {
            await expect(servicio(marea).generarWord('m', 'Alguien')).resolves.toBeNull();
        }
    });
});
