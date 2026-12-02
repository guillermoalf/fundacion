/**
 * Conteo semanal de inventario: lo que dice el sistema contra lo que queda de verdad.
 * Menos de lo esperado = se consumió (salida). Más = algo entró sin registrarse (ajuste, para revisar).
 */
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function movimientoPorConteo(enSistema: number, contado: number): { tipo: "salida" | "ajuste"; cantidad: number } | null {
  const diferencia = r3(enSistema - contado);
  if (diferencia === 0) return null;
  return diferencia > 0 ? { tipo: "salida", cantidad: diferencia } : { tipo: "ajuste", cantidad: -diferencia };
}
