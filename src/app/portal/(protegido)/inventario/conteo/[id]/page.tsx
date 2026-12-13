import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { obtenerSesion } from "@/lib/portal/sesion";
import { cantidad, fecha, fechaHora } from "@/lib/portal/formato";
import { detalleConteo } from "@/lib/portal/conteos";
import Encabezado from "../../../../_ui/Encabezado";
import Tabla from "../../../../_ui/Tabla";
import { estiloBoton } from "../../../../_ui/estilos";
import EliminarConteo from "./Eliminar";

export const metadata: Metadata = { title: "Reporte del conteo" };

/** Lo que cambió en un conteo semanal: cuánto había antes de cada producto, cuánto quedó y qué se registró. */
export default async function ReporteConteoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { consultar, esAdmin } = await obtenerSesion();
  const d = await consultar((tx) => detalleConteo(tx, id));
  if (!d) notFound();
  const { conteo: c, lineas } = d;
  const consumo = lineas.filter((l) => l.diferencia < 0).length;
  const ajustes = lineas.filter((l) => l.diferencia > 0).length;

  return (
    <>
      <Encabezado
        migas={[{ etiqueta: "Inventario", href: "/portal/inventario" }, { etiqueta: "Conteo semanal", href: "/portal/inventario/conteo" }, { etiqueta: `Conteo del ${fecha(c.fecha)}` }]}
        titulo={`Conteo del ${fecha(c.fecha)}`}
        descripcion={[c.informado_por ? `Informó: ${c.informado_por}` : null, c.digito ? `Digitó: ${c.digito}` : null, `Guardado el ${fechaHora(c.creado_en)}`, c.notas].filter(Boolean).join(" · ")}
        acciones={<>
          <a href={`/portal/inventario/conteo/${c.id}/descargar`} className={estiloBoton.primario}>Exportar Excel</a>
          {esAdmin && <EliminarConteo id={c.id} fecha={fecha(c.fecha)!} />}
        </>}
      />
      <p className="mb-4 rounded-xl bg-slate-50 px-4 py-3">
        {lineas.length} producto(s) contados · {consumo} con consumo · {ajustes} con más de lo registrado · {lineas.length - consumo - ajustes} sin cambio
      </p>
      <Tabla
        id="reporte-conteo"
        columnas={[
          { clave: "producto", titulo: "Producto" }, { clave: "categoria", titulo: "Categoría", ocultarEnMovil: true },
          { clave: "antes", titulo: "Antes del conteo", alinear: "derecha" }, { clave: "quedo", titulo: "Quedó", alinear: "derecha" },
          { clave: "diferencia", titulo: "Diferencia", alinear: "derecha" }, { clave: "registro", titulo: "Qué se registró" },
        ]}
        filtros={[{ clave: "categoria", titulo: "Categoría" }, { clave: "registro", titulo: "Qué se registró" }]}
        filas={lineas.map((l) => ({
          id: l.id,
          href: `/portal/inventario/productos/${l.id}`,
          celdas: {
            producto: l.nombre, categoria: l.categoria, antes: `${cantidad(l.antes)} ${l.unidad}`, quedo: `${cantidad(l.quedo)} ${l.unidad}`,
            diferencia: l.diferencia === 0 ? "—" : { texto: `${l.diferencia > 0 ? "+" : "−"}${cantidad(Math.abs(l.diferencia))}`, tono: l.diferencia > 0 ? "ambar" : "gris" },
            registro: l.diferencia > 0 ? { texto: l.registro, tono: "ambar" } : l.registro,
          },
          orden: { antes: l.antes, quedo: l.quedo, diferencia: l.diferencia },
          filtros: { categoria: l.categoria, registro: l.registro },
        }))}
      />
    </>
  );
}
