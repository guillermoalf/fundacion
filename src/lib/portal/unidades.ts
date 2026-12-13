/**
 * Unidades fijas del inventario (decisión 13/12/2026): al crear o editar un producto solo se escoge de esta lista,
 * y cada categoría puede limitarla (`categorias_producto.unidades`; null = todas). La misma lista vive en la base
 * (`unidades_validas()`), que rechaza cualquier otra.
 */
export const UNIDADES = [
  "unidad", "kilo", "gramo", "litro", "mililitro", "galón", "paquete", "bolsa", "caja", "docena",
  "frasco", "botella", "lata", "rollo", "racimo", "saco", "cartón",
] as const;
export type Unidad = (typeof UNIDADES)[number];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\.$/, "");
const EQUIVALENTES: Record<string, Unidad> = {
  unid: "unidad", unidad: "unidad", unidades: "unidad", und: "unidad", unds: "unidad", u: "unidad", un: "unidad", uds: "unidad", ud: "unidad", sp: "unidad",
  kg: "kilo", kgs: "kilo", kilo: "kilo", kilos: "kilo", kilogramo: "kilo", kilogramos: "kilo",
  g: "gramo", gr: "gramo", grs: "gramo", gramo: "gramo", gramos: "gramo",
  l: "litro", lt: "litro", lts: "litro", litro: "litro", litros: "litro",
  ml: "mililitro", mililitro: "mililitro", mililitros: "mililitro",
  gal: "galón", galon: "galón", galones: "galón",
  paq: "paquete", paquete: "paquete", paquetes: "paquete",
  bolsa: "bolsa", bolsas: "bolsa", caja: "caja", cajas: "caja", docena: "docena", docenas: "docena",
  frasco: "frasco", frascos: "frasco", botella: "botella", botellas: "botella", lata: "lata", latas: "lata",
  rollo: "rollo", rollos: "rollo", racimo: "racimo", racimos: "racimo", saco: "saco", sacos: "saco", carton: "cartón", cartones: "cartón",
};

/** «Unid», «UND», «Kg», «kilos»… → la unidad del sistema; null si no se reconoce (hay que escogerla). */
export function normalizarUnidad(texto: string | null | undefined): Unidad | null {
  if (!texto) return null;
  return EQUIVALENTES[sinTildes(texto)] ?? null;
}

/** Unidades que ofrece una categoría (todas si no tiene límite). */
export const unidadesDe = (permitidas: string[] | null | undefined): readonly string[] => (permitidas?.length ? permitidas : UNIDADES);

/** La unidad del producto no es del sistema o no la permite su categoría: hay que corregirla. */
export const unidadPorRevisar = (unidad: string, permitidas: string[] | null | undefined) => !unidadesDe(permitidas).includes(unidad);
