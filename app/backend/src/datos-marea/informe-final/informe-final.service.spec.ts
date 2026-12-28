import { InformeFinalService, partirNombre } from './informe-final.service';

const servicio = (prisma: any) => new InformeFinalService(prisma);
const yo = { id: 'u1', fullName: 'Ana Pérez' };

describe('InformeFinalService', () => {
    it('separa apellido y nombre', () => {
        expect(partirNombre('Pérez, Ana María')).toEqual({ apellido: 'Pérez', nombre: 'Ana María' });
        expect(partirNombre('Ana Pérez')).toEqual({ apellido: 'Pérez', nombre: 'Ana' });
        expect(partirNombre('Ana')).toEqual({ apellido: 'Ana', nombre: '' });
    });

    it('rechaza una marea que no existe o sin datos consolidados', async () => {
        const de = (marea: unknown) => servicio({ marea: { findUnique: () => Promise.resolve(marea) } });
        await expect(de(null).preparar('x', yo)).rejects.toThrow('no existe');
        await expect(de({ datos: null }).preparar('x', yo)).rejects.toThrow('datos consolidados');
    });

    it('no deja poner como autor a otra persona', async () => {
        const s = servicio({
            marea: { findUnique: () => Promise.resolve({ datos: {} }) },
            loteImportacion: { findFirst: () => Promise.resolve({ consolidadoPor: { id: 'u2', fullName: 'Juan Gómez' } }) },
        });
        await expect(s.generar('x', { preparadoPorId: 'u3' }, yo)).rejects.toThrow('solo puede figurar');
    });
});
