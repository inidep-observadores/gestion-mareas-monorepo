import * as fs from 'fs';
import * as path from 'path';

/**
 * La consolidación copia campo por campo. Este test falla si el esquema suma un dato o una tabla a las definitivas y
 * la consolidación no los lleva.
 */
const esquema = fs.readFileSync(path.join(__dirname, '..', '..', 'prisma', 'schema.prisma'), 'utf-8');
const servicio = fs.readFileSync(path.join(__dirname, 'consolidacion-marea.service.ts'), 'utf-8');

const modelos = new Map([...esquema.matchAll(/^model (\w+) \{\r?\n([\s\S]*?)^\}/gm)].map((m) => [m[1], m[2]]));
const campos = (modelo: string) => [...modelos.get(modelo)!.matchAll(/^\s+(\w+)\s+(?:String|Int|Boolean|DateTime|Float|Decimal|Json|BigInt)\??\s/gm)].map((m) => m[1]);
/** Las definitivas: las que tienen su par en el área de trabajo. */
const definitivas = [...modelos.keys()].filter((m) => modelos.has(`Imp${m}`));

describe('Consolidación', () => {
    it.each(definitivas)('lleva todos los datos de %s', (modelo) => {
        const delegado = modelo[0].toLowerCase() + modelo.slice(1);
        const alta = servicio.match(new RegExp(`tx\\.${delegado}\\.create(?:Many)?\\(\\{[\\s\\S]*?\\n\\s*\\}\\);`));
        expect(alta).not.toBeNull();
        expect(campos(modelo).filter((c) => !new RegExp(`\\b${c}:`).test(alta![0]))).toEqual([]);
    });
});
