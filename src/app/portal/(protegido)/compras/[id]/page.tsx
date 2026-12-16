import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { obtenerSesion } from "@/lib/portal/sesion";
import { cantidad, colones, fecha } from "@/lib/portal/formato";
import Encabezado from "../../../_ui/Encabezado";
import EliminarCompra from "./Eliminar";
import { Insignia, Valor } from "../../../_ui/Insignias";
import { estiloBoton, estiloTarjeta } from "../../../_ui/estilos";
import { AdjuntarFactura, LigarActivo, PasarAActivos } from "./Adjuntos";
import { alfa } from "@/lib/db/orden";

export const metadata: Metadata = { title: "Compra" };

export default async function CompraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ guardado?: string }> }) {
  const { id } = await params;
  const { guardado } = await searchParams;
  const { consultar, puedeEscribir, esAdmin } = await obtenerSesion();
  const d = await consultar(async (tx) => {
    const c = await tx.selectFrom("compras as c").innerJoin("proveedores as p", "p.id", "c.proveedor_id").innerJoin("fuentes_financiamiento as f", "f.id", "c.fuente_id")
      .leftJoin("perfiles as u", "u.id", "c.registrado_por")
      .select(["c.id", "c.fecha", "c.numero_factura", "c.subtotal", "c.iva", "c.total", "c.factura_url", "c.observaciones", "c.creado_en", "p.nombre as proveedor", "f.codigo as fuente", "u.nombre as quien"])
      .where("c.id", "=", id).executeTakeFirst();
    if (!c) return null;
    const lineas = await tx.selectFrom("compra_lineas").selectAll().where("compra_id", "=", id).orderBy("id").execute();
    const ids = lineas.map((l) => l.id);
    const archivos = await tx.selectFrom("compra_archivos as ca").innerJoin("archivos as a", "a.id", "ca.archivo_id").select(["a.id", "a.nombre", "a.tipo", "a.tamano"]).where("ca.compra_id", "=", id).orderBy(alfa("a.nombre")).execute();
    const [activos, entradas, sinFactura] = await Promise.all([
      ids.length ? tx.selectFrom("activos as a").leftJoin("ubicaciones as u", "u.id", "a.ubicacion_id").select(["a.id", "a.placa", "a.tipo_bien", "a.compra_linea_id", "u.nombre as ubicacion"]).where("a.compra_linea_id", "in", ids).execute() : [],
      ids.length ? tx.selectFrom("inventario_movimientos as m").innerJoin("productos as p", "p.id", "m.producto_id").select(["m.id", "m.cantidad", "m.fecha_vencimiento", "m.compra_linea_id", "p.nombre", "p.unidad"]).where("m.compra_linea_id", "in", ids).execute() : [],
      tx.selectFrom("activos").select(["id", "placa", "tipo_bien"]).where("compra_linea_id", "is", null).where("estado", "<>", "dado_de_baja").orderBy(alfa("tipo_bien")).execute(),
    ]);
    // Conteos semanales hechos después de la compra con alguno de sus productos: si se elimina la compra, ya no cuadran.
    const productos = lineas.map((l) => l.producto_id).filter((p): p is number => p !== null);
    const conteos = esAdmin && productos.length
      ? await tx.selectFrom("conteos_inventario as ci").select(["ci.id", "ci.fecha"]).where("ci.fecha", ">=", c.fecha)
        .where((eb) => eb.exists(eb.selectFrom("conteo_inventario_lineas as cl").select("cl.conteo_id").whereRef("cl.conteo_id", "=", "ci.id").where("cl.producto_id", "in", productos)))
        .orderBy("ci.fecha").execute()
      : [];
    const creados = esAdmin && ids.length
      ? Number((await tx.selectFrom("activos").select(({ fn }) => fn.countAll<number>().as("n")).where("compra_linea_id", "in", ids).where("creado_en", ">=", c.creado_en).executeTakeFirstOrThrow()).n)
      : 0;
    return { c, lineas, activos, entradas, sinFactura, archivos, conteos, creados };
  });
  if (!d) notFound();
  const { c, lineas, activos, entradas, sinFactura, archivos, conteos, creados } = d;
  const TIPO = { activo: ["Activo", "azul"], consumible: ["Inventario", "verde"], servicio: ["Servicio", "gris"] } as const;

  return (
    <>
      <Encabezado
        migas={[{ etiqueta: "Compras", href: "/portal/compras" }, { etiqueta: `Factura ${c.numero_factura}` }]}
        titulo={`Factura N.º ${c.numero_factura}`}
        descripcion={`${c.proveedor} · ${fecha(c.fecha)} · fondos ${c.fuente}`}
      />
      {guardado && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">Compra registrada.</p>}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className={`${estiloTarjeta} space-y-4`}>
          <h2 className="text-xl font-semibold">Líneas</h2>
          {lineas.map((l) => {
            const suyos = activos.filter((a) => a.compra_linea_id === l.id);
            const suyas = entradas.filter((e) => e.compra_linea_id === l.id);
            return (
              <div key={l.id} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold"><Insignia tono={TIPO[l.tipo][1]}>{TIPO[l.tipo][0]}</Insignia> {l.descripcion}</p>
                  <p className="tabular-nums">{cantidad(l.cantidad)} {l.unidad} × {colones(l.precio_unitario)} = <strong>{colones(l.total_linea)}</strong></p>
                </div>
                {suyos.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {suyos.map((a) => (
                      <li key={a.id}><Link href={`/portal/activos/${a.id}`} className="inline-block rounded-lg bg-white px-3 py-1 text-base font-medium text-sky-700 ring-1 ring-slate-200 hover:underline">{a.placa ? `Placa ${a.placa}` : "Sin placa"} · {a.ubicacion}</Link></li>
                    ))}
                  </ul>
                )}
                {suyas.map((e) => (
                  <p key={e.id} className="text-base text-slate-700">
                    Entró al inventario: {cantidad(e.cantidad)} {e.unidad} de <Link className={estiloBoton.enlace} href="/portal/inventario">{e.nombre}</Link>
                    {e.fecha_vencimiento && ` · vence ${fecha(e.fecha_vencimiento)}`}
                  </p>
                ))}
                {l.tipo === "consumible" && puedeEscribir && (
                  <div className="flex flex-wrap items-center gap-3">
                    <PasarAActivos lineaId={l.id} descripcion={l.descripcion} unidades={Number(l.cantidad)} />
                    <span className="text-sm text-slate-500">Si no es perecedero (mueble, equipo, útiles…), es un activo.</span>
                  </div>
                )}
                {l.tipo === "activo" && puedeEscribir && (
                  <LigarActivo compraId={c.id} lineaId={l.id} opciones={sinFactura.map((a) => ({ valor: a.id, texto: `${a.tipo_bien}${a.placa ? ` · placa ${a.placa}` : " · sin placa"}` }))} />
                )}
              </div>
            );
          })}
          <div className="space-y-1 border-t border-slate-200 pt-3 text-right text-base tabular-nums">
            <p>Subtotal: {colones(c.subtotal)}</p>
            <p>IVA: {colones(c.iva)}</p>
            <p className="text-xl font-bold">Total: {colones(c.total)}</p>
          </div>
        </section>
        <aside className="space-y-6">
          <section className={`${estiloTarjeta} space-y-3`}>
            <h2 className="text-xl font-semibold">Archivos de la factura</h2>
            {archivos.length > 0 ? (
              <ul className="space-y-1">
                {archivos.map((a) => (
                  <li key={a.id}><a href={`/portal/archivos/${a.id}`} target="_blank" className={estiloBoton.enlace}>{a.tipo.includes("xml") ? "XML" : a.tipo === "application/pdf" ? "PDF" : "Foto"}: {a.nombre}</a></li>
                ))}
              </ul>
            ) : c.factura_url ? (
              <a href={c.factura_url} target="_blank" className={estiloBoton.secundario}>Ver la foto o PDF</a>
            ) : (
              <p><Valor v={null} que="la factura" /> Sin archivos de la factura.</p>
            )}
            {puedeEscribir && <AdjuntarFactura id={c.id} />}
            {c.observaciones && <p className="whitespace-pre-line text-slate-700">{c.observaciones}</p>}
            <p className="text-sm text-slate-500">Registrada por {c.quien ?? "—"}.</p>
          </section>
          {esAdmin && (
            <section className={`${estiloTarjeta} space-y-3`}>
              <h2 className="text-xl font-semibold">Eliminar compra</h2>
              <p className="text-base text-slate-600">Para compras de prueba o mal ingresadas. Se borra la factura, lo que entró al inventario{creados > 0 && ` y ${creados === 1 ? "el activo que creó" : `los ${creados} activos que creó`}`}. Queda anotado en la bitácora.</p>
              {conteos.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                  <p>Después de esta compra hubo {conteos.length === 1 ? "un conteo semanal" : `${conteos.length} conteos semanales`} con estos productos. Al eliminarla, {conteos.length === 1 ? "ese conteo ya no cuadra" : "esos conteos ya no cuadran"}: si también eran de prueba, elimínelos.</p>
                  <ul className="mt-1 flex flex-wrap gap-x-4">
                    {conteos.map((k) => <li key={k.id}><Link className={estiloBoton.enlace} href={`/portal/inventario/conteo/${k.id}`}>Conteo del {fecha(k.fecha)}</Link></li>)}
                  </ul>
                </div>
              )}
              <EliminarCompra id={c.id} factura={c.numero_factura} creados={creados} />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
