import type { Metadata } from "next";
import { sql } from "kysely";
import { obtenerSesion } from "@/lib/portal/sesion";
import { fecha, hoyCR } from "@/lib/portal/formato";
import { alfa } from "@/lib/db/orden";
import Encabezado from "../../../_ui/Encabezado";
import Tabla from "../../../_ui/Tabla";
import SinPermiso from "../../../_ui/SinPermiso";
import { estiloTarjeta } from "../../../_ui/estilos";
import FormularioConteo from "./FormularioConteo";

export const metadata: Metadata = { title: "Conteo semanal" };

const GRUPO: Record<string, string> = { alimentos: "Alimentos", aseo: "Limpieza", ninguno: "Otros" };

/** Conteo semanal por teléfono: la dirección digita cuánto queda; la diferencia entra como consumo. */
export default async function ConteoInventarioPage({ searchParams }: { searchParams: Promise<{ eliminado?: string }> }) {
  const { eliminado } = await searchParams;
  const { consultar, puedeEscribir } = await obtenerSesion();
  if (!puedeEscribir) return <SinPermiso que="registrar conteos de inventario" />;
  const hoy = hoyCR();
  const d = await consultar(async (tx) => ({
    productos: await tx.selectFrom("v_saldo_inventario as v").innerJoin("productos as p", "p.id", "v.producto_id")
      .innerJoin("categorias_producto as c", "c.codigo", "p.categoria")
      .select(["p.id", "p.nombre", "p.unidad", "c.nombre as categoria", "c.reporte", "c.orden", "v.saldo"])
      .where("p.activo", "=", true).orderBy("c.orden").orderBy(alfa("p.nombre")).execute(),
    personas: (await tx.selectFrom("empleados").select("nombre").where("activo", "=", true).orderBy(alfa("nombre")).execute()).map((e) => e.nombre),
    conteos: await tx.selectFrom("conteos_inventario as c").leftJoin("perfiles as u", "u.id", "c.registrado_por")
      .select(["c.id", "c.fecha", "c.informado_por", "u.nombre as quien",
        sql<number>`(select count(*)::int from conteo_inventario_lineas l where l.conteo_id = c.id)`.as("productos"),
        sql<number>`(select count(*)::int from inventario_movimientos m where m.conteo_id = c.id and m.tipo = 'ajuste')`.as("ajustes")])
      .orderBy("c.fecha", "desc").orderBy("c.creado_en", "desc").limit(30).execute(),
  }));
  const productos = d.productos.map((p) => ({ id: p.id, nombre: p.nombre, unidad: p.unidad, categoria: p.categoria, grupo: GRUPO[p.reporte] ?? "Otros", saldo: Number(p.saldo) }));
  const grupos = ["Alimentos", "Limpieza", "Otros"].filter((g) => productos.some((p) => p.grupo === g));

  return (
    <>
      <Encabezado migas={[{ etiqueta: "Inventario", href: "/portal/inventario" }, { etiqueta: "Conteo semanal" }]} titulo="Conteo semanal" />
      {eliminado && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">Conteo eliminado: el inventario volvió a como estaba antes de ese conteo.</p>}
      <section className={`${estiloTarjeta} mb-8`}>
        <FormularioConteo productos={productos} grupos={grupos} personas={d.personas} hoy={hoy} />
      </section>
      <h2 className="mb-3 text-xl font-semibold">Conteos anteriores</h2>
      <Tabla
        id="conteos-inventario"
        columnas={[{ clave: "fecha", titulo: "Fecha" }, { clave: "informo", titulo: "Informó" }, { clave: "productos", titulo: "Productos contados", alinear: "derecha" },
          { clave: "ajustes", titulo: "Con más de lo registrado", alinear: "derecha" }, { clave: "quien", titulo: "Digitó", ocultarEnMovil: true },
          { clave: "reporte", titulo: "" }]}
        filas={d.conteos.map((c) => ({
          id: c.id,
          href: `/portal/inventario/conteo/${c.id}`,
          celdas: {
            fecha: fecha(c.fecha), informo: c.informado_por ?? { vacio: true }, productos: c.productos,
            ajustes: c.ajustes ? { texto: String(c.ajustes), tono: "ambar" } : "—", quien: c.quien ?? { vacio: true },
            reporte: { texto: "Ver reporte", href: `/portal/inventario/conteo/${c.id}` },
          },
          orden: { fecha: c.fecha, productos: c.productos, ajustes: c.ajustes },
        }))}
      />
    </>
  );
}
