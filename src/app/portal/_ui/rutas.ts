/**
 * Recorrido del usuario por las páginas del portal (para la flecha «Volver»).
 * Solo cuenta las rutas: cambiar de pestaña o de mes dentro de una ficha (mismo pathname, otro ?query)
 * no agrega un paso, solo actualiza dónde se está. Se guarda por pestaña del navegador (sessionStorage).
 */
const CLAVE = "fcf:rutas";

function ruta(url: string) { return url.split("?")[0]; }

function leer(): string[] {
  try { const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function guardar(pila: string[]) {
  try { sessionStorage.setItem(CLAVE, JSON.stringify(pila.slice(-50))); } catch { /* sin almacenamiento */ }
}

/** Se llama en cada navegación con la URL actual (pathname + query). */
export function registrarRuta(url: string) {
  const pila = leer();
  const ultima = pila[pila.length - 1];
  if (ultima !== undefined && ruta(ultima) === ruta(url)) pila[pila.length - 1] = url; // misma ficha: otra pestaña o mes
  else if (pila.length >= 2 && ruta(pila[pila.length - 2]) === ruta(url)) { pila.pop(); pila[pila.length - 1] = url; } // volvió atrás
  else pila.push(url);
  guardar(pila);
}

/** La página anterior a la actual (otra ruta), con la query que tenía, o null si se entró directo. */
export function rutaAnterior(): string | null {
  const pila = leer();
  return pila.length >= 2 ? pila[pila.length - 2] : null;
}
