/** `aaaa-mm-dd` → `dd/mm/aaaa`. */
export const fecha = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

export function hoy(diasAtras = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
