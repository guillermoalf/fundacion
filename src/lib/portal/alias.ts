import type { Tx } from "@/lib/db";

/** «Melón, fresco  o refrigerado» → «melon, fresco o refrigerado» (igual que la migración que crea producto_alias). */
export const normalizarDescripcion = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Producto de cada línea de una factura: primero el nombre que ese proveedor ya usó (lo que se asignó antes),
 * luego el mismo nombre con otro proveedor y por último un producto que se llame igual. Solo productos activos.
 */
export async function productosDeFactura(tx: Tx, proveedorId: number | null, descripciones: string[]): Promise<(number | null)[]> {
  const norm = descripciones.map(normalizarDescripcion);
  const [alias, productos] = await Promise.all([
    norm.length ? tx.selectFrom("producto_alias as a").innerJoin("productos as p", "p.id", "a.producto_id")
      .select(["a.proveedor_id", "a.descripcion", "a.producto_id", "a.creado_en"]).where("p.activo", "=", true).where("a.descripcion", "in", norm)
      .orderBy("a.creado_en", "desc").execute() : [],
    tx.selectFrom("productos").select(["id", "nombre"]).where("activo", "=", true).execute(),
  ]);
  return norm.map((d) =>
    alias.find((a) => a.descripcion === d && a.proveedor_id === proveedorId)?.producto_id
    ?? alias.find((a) => a.descripcion === d)?.producto_id
    ?? productos.find((p) => normalizarDescripcion(p.nombre) === d)?.id
    ?? null);
}

/** Recuerda a qué producto corresponde el nombre con que el proveedor lo facturó (la próxima factura lo reconoce sola). */
export async function recordarAlias(tx: Tx, proveedorId: number, descripcion: string, productoId: number) {
  const d = normalizarDescripcion(descripcion);
  if (!d) return;
  await tx.insertInto("producto_alias").values({ proveedor_id: proveedorId, descripcion: d, producto_id: productoId })
    .onConflict((oc) => oc.columns(["proveedor_id", "descripcion"]).doUpdateSet({ producto_id: productoId })).execute();
}
