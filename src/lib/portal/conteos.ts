import type { Tx } from "@/lib/db";
import { alfa } from "@/lib/db/orden";

/** Un conteo semanal con cada producto: lo que había antes, lo que quedó y qué se registró. */
export async function detalleConteo(tx: Tx, id: string) {
  const c = await tx.selectFrom("conteos_inventario as c").leftJoin("perfiles as u", "u.id", "c.registrado_por")
    .select(["c.id", "c.fecha", "c.informado_por", "c.notas", "c.creado_en", "u.nombre as digito"]).where("c.id", "=", id).executeTakeFirst();
  if (!c) return null;
  const lineas = await tx.selectFrom("conteo_inventario_lineas as l").innerJoin("productos as p", "p.id", "l.producto_id")
    .innerJoin("categorias_producto as cp", "cp.codigo", "p.categoria")
    .select(["p.id", "p.nombre", "p.unidad", "cp.nombre as categoria", "l.en_sistema", "l.contado"])
    .where("l.conteo_id", "=", id).orderBy("cp.orden").orderBy(alfa("p.nombre")).execute();
  return {
    conteo: c,
    lineas: lineas.map((l) => {
      const antes = Number(l.en_sistema), quedo = Number(l.contado);
      const diferencia = Math.round((quedo - antes) * 1000) / 1000;
      return { ...l, antes, quedo, diferencia, registro: diferencia < 0 ? "Consumo" : diferencia > 0 ? "Ajuste (había más)" : "Sin cambio" };
    }),
  };
}
