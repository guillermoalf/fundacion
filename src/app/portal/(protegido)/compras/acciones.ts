"use server";

import { ivaPorLinea } from "@/lib/calculos/precios";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/portal/sesion";
import { ejecutar, ErrorUsuario, entero, numero, texto, textoObligatorio, type Resultado } from "@/lib/portal/acciones";
import { idsArchivos, rutaArchivo } from "@/lib/portal/archivos";
import { normalizarUnidad } from "@/lib/portal/unidades";
import { productosDeFactura, recordarAlias } from "@/lib/portal/alias";
import { umbralActivo } from "@/lib/portal/catalogos";
import { leerFacturaElectronica, type FacturaElectronica } from "@/lib/importacion/facturaElectronica";
import { sql } from "kysely";
import type { TipoLineaCompra } from "@/lib/db/tipos";

type R = Resultado | null;

export type LineaCompra = {
  tipo: TipoLineaCompra;
  descripcion: string;
  cantidad: string;
  unidad: string;
  precio: string;
  producto_id?: string; // "nuevo" = crear el producto con los campos nuevo_*
  nuevo_categoria?: string;
  vencimiento?: string;
  ubicacion_id?: string;
  categoria_id?: string;
  placas?: string;
  es_activo_igual?: boolean;
  /** IVA de la línea según la factura electrónica (si se subió el XML). */
  iva?: string;
};

const num = (s: string | undefined, que: string) => {
  const t = (s ?? "").trim().replace(/[₡\s]/g, "");
  const n = Number(/,\d{1,3}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  if (t === "" || !Number.isFinite(n)) throw new ErrorUsuario(`Falta ${que} o no es un número válido.`);
  return n;
};

export type DatosXml = Resultado<{
  esFactura: boolean;
  factura?: FacturaElectronica;
  proveedorId?: number | null;
  productos?: { linea: number; productoId: number | null }[];
  umbral?: number | null;
}> | null;

/** Lee el XML de la factura electrónica (ya subido) para llenar la compra: proveedor, número, fecha y líneas. */
export async function leerFacturaXml(archivoId: string): Promise<DatosXml> {
  const { consultar } = await obtenerSesion();
  return ejecutar(async () => {
    return consultar(async (tx) => {
      const a = await tx.selectFrom("archivos").select(["tipo", "contenido"]).where("id", "=", archivoId).executeTakeFirst();
      if (!a) throw new ErrorUsuario("No se encontró el archivo.");
      const r = leerFacturaElectronica(Buffer.from(a.contenido).toString("utf8"));
      if (r.tipo !== "factura") return { esFactura: false };
      const f = r.factura;
      const prov = await tx.selectFrom("proveedores").select("id")
        .where((eb) => eb.or([eb("cedula_juridica", "=", f.emisor.identificacion ?? "-"), eb(sql`lower(nombre)`, "=", f.emisor.nombre.toLowerCase()), eb(sql`lower(nombre)`, "=", (f.emisor.nombreComercial ?? "-").toLowerCase())]))
        .executeTakeFirst();
      // Cada línea se reconoce por el nombre con que ese proveedor ya la facturó antes (o un producto que se llame igual).
      const ids = await productosDeFactura(tx, prov?.id ?? null, f.lineas.map((l) => l.detalle));
      return {
        esFactura: true,
        factura: f,
        proveedorId: prov?.id ?? null,
        productos: f.lineas.map((_, i) => ({ linea: i, productoId: ids[i] })),
        umbral: await umbralActivo(tx, f.fecha),
      };
    });
  });
}

export async function registrarCompra(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    let proveedor = entero(f, "proveedor_id");
    const proveedorNuevo = texto(f, "proveedor_nuevo");
    const fuente = entero(f, "fuente_id");
    if (!proveedor && !proveedorNuevo) throw new ErrorUsuario("Elija el proveedor.");
    if (!fuente) throw new ErrorUsuario("Elija con qué fondos se pagó (fuente de financiamiento).");
    const numeroFactura = textoObligatorio(f, "numero_factura", "el número de factura");
    const fecha = textoObligatorio(f, "fecha", "la fecha de la factura");
    const iva = numero(f, "iva") ?? 0;
    const lineas = JSON.parse(String(f.get("lineas") ?? "[]")) as (LineaCompra & { nuevo_nombre?: string; nuevo_unidad?: string })[];
    if (lineas.length === 0) throw new ErrorUsuario("Agregue al menos una línea a la factura.");

    const limpias = lineas.map((l, i) => {
      const n = i + 1;
      const descripcion = l.descripcion?.trim();
      if (!descripcion) throw new ErrorUsuario(`Falta la descripción en la línea ${n}.`);
      const cantidad = num(l.cantidad, `la cantidad en la línea ${n}`);
      const precio = num(l.precio, `el precio por unidad en la línea ${n}`);
      if (cantidad <= 0) throw new ErrorUsuario(`La cantidad de la línea ${n} debe ser mayor que cero.`);
      if (precio < 0) throw new ErrorUsuario(`El precio de la línea ${n} no puede ser negativo.`);
      if (l.tipo === "consumible" && !l.producto_id) throw new ErrorUsuario(`En la línea ${n} elija el producto del inventario (o «Producto nuevo»).`);
      if (l.tipo === "consumible" && l.producto_id === "nuevo" && !l.nuevo_categoria) throw new ErrorUsuario(`En la línea ${n} falta la «Categoría en el inventario» del producto nuevo (el último campo, al lado de la unidad). Elija por ejemplo «Material didáctico» o «Limpieza»: con ella sale en el control de inventario que corresponde.`);
      if (l.tipo === "activo" && !Number.isInteger(cantidad)) throw new ErrorUsuario(`En la línea ${n} (activo) la cantidad debe ser un número entero.`);
      const placas = (l.placas ?? "").split(/[,;\s]+/).map((p) => p.trim()).filter(Boolean);
      if (l.tipo === "activo" && placas.length > cantidad) throw new ErrorUsuario(`En la línea ${n} hay más placas (${placas.length}) que unidades (${cantidad}).`);
      return { ...l, n, descripcion, cantidad, precio, placas };
    });
    const subtotal = limpias.reduce((s, l) => s + Math.round(l.cantidad * l.precio * 100) / 100, 0);
    const ivas = ivaPorLinea(limpias.map((l) => ({ monto: Math.round(l.cantidad * l.precio * 100) / 100, iva: l.iva !== undefined && l.iva !== "" ? Number(l.iva) : null })), iva);
    const adjuntos = idsArchivos(f.get("archivos"));

    const id = await consultar(async (tx) => {
      if (!proveedor) {
        const existente = await tx.selectFrom("proveedores").select("id").where(sql`lower(nombre)`, "=", proveedorNuevo!.toLowerCase()).executeTakeFirst();
        proveedor = existente?.id ?? (await tx.insertInto("proveedores").values({ nombre: proveedorNuevo!, cedula_juridica: texto(f, "proveedor_cedula") }).returning("id").executeTakeFirstOrThrow()).id;
      }
      const archivos = adjuntos.length
        ? await tx.selectFrom("archivos").select(["id", "tipo"]).where("id", "in", adjuntos).execute()
        : [];
      const principal = archivos.find((a) => a.tipo === "application/pdf") ?? archivos.find((a) => a.tipo.startsWith("image/")) ?? archivos[0];
      const { id } = await tx.insertInto("compras").values({
        proveedor_id: proveedor, fuente_id: fuente, numero_factura: numeroFactura, fecha, subtotal, iva, total: subtotal + iva,
        factura_url: principal ? rutaArchivo(principal.id) : null, observaciones: texto(f, "observaciones"),
      }).returning("id").executeTakeFirstOrThrow();
      if (archivos.length) await tx.insertInto("compra_archivos").values(archivos.map((a) => ({ compra_id: id, archivo_id: a.id }))).execute();

      for (const [i, l] of limpias.entries()) {
        let productoId = l.tipo === "consumible" && l.producto_id !== "nuevo" ? Number(l.producto_id) : null;
        if (l.tipo === "consumible" && l.producto_id === "nuevo") {
          const nombre = (l.nuevo_nombre ?? l.descripcion).trim();
          const unidad = normalizarUnidad(l.nuevo_unidad) ?? normalizarUnidad(l.unidad);
          if (!unidad) throw new ErrorUsuario(`En la línea ${i + 1} escoja la «Unidad en el inventario» del producto nuevo.`);
          const ya = await tx.selectFrom("productos").select("id").where("nombre", "=", nombre).where("unidad", "=", unidad).executeTakeFirst();
          productoId = ya?.id ?? (await tx.insertInto("productos").values({
            nombre, unidad, categoria: (l.nuevo_categoria ?? "otro"), proveedor_habitual_id: proveedor,
          }).returning("id").executeTakeFirstOrThrow()).id;
        }
        // La próxima factura de este proveedor con esta misma descripción va sola a este producto.
        if (l.tipo === "consumible" && productoId) await recordarAlias(tx, proveedor!, l.descripcion, productoId);
        const { id: lineaId } = await tx.insertInto("compra_lineas").values({
          compra_id: id, tipo: l.tipo, descripcion: l.descripcion, cantidad: l.cantidad, unidad: l.unidad || "unidad",
          precio_unitario: l.precio, producto_id: productoId, iva_linea: ivas[i],
        }).returning("id").executeTakeFirstOrThrow();

        if (l.tipo === "consumible") {
          await tx.insertInto("inventario_movimientos").values({
            producto_id: productoId!, tipo: "entrada", cantidad: l.cantidad, fecha, compra_linea_id: lineaId, fecha_vencimiento: l.vencimiento || null,
          }).execute();
        }
        if (l.tipo === "activo") {
          const ubicacion = l.ubicacion_id ? Number(l.ubicacion_id) : null;
          // Un activo por unidad: cada uno lleva su placa (las que falten quedan en Pendientes).
          for (let u = 0; u < l.cantidad; u++) {
            const { id: activoId } = await tx.insertInto("activos").values({
              tipo_bien: l.descripcion, placa: l.placas[u] ?? null, ubicacion_id: ubicacion, fuente_id: fuente,
              categoria_id: l.categoria_id ? Number(l.categoria_id) : null, compra_linea_id: lineaId, fecha_adquisicion: fecha, costo: l.precio,
            }).returning("id").executeTakeFirstOrThrow();
            await tx.insertInto("activo_movimientos").values({
              activo_id: activoId, tipo: "alta", fecha, ubicacion_destino_id: ubicacion, motivo: `Compra, factura N.º ${numeroFactura}`,
            }).execute();
          }
        }
      }
      return id;
    });
    return { id };
  });
  if (r.ok) {
    revalidatePath("/portal/compras");
    redirect(`/portal/compras/${r.id}?guardado=1`);
  }
  return r;
}

/** Liga a una línea de activo un activo que ya estaba registrado (por ejemplo, importado del Excel sin factura). */
export async function ligarActivo(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    const linea = textoObligatorio(f, "linea_id", "la línea");
    const activo = textoObligatorio(f, "activo_id", "el activo");
    await consultar(async (tx) => {
      const n = await tx.updateTable("activos").set({ compra_linea_id: linea }).where("id", "=", activo).where("compra_linea_id", "is", null).returning("id").executeTakeFirst();
      if (!n) throw new ErrorUsuario("Ese activo ya tiene una factura ligada o no tiene permiso.");
    });
    return {};
  });
  if (r.ok) revalidatePath(`/portal/compras/${String(f.get("compra_id"))}`);
  return r;
}

/** Archivos de la factura que se agregan después (PDF, XML o foto). */
export async function adjuntarFactura(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const id = String(f.get("id"));
  const r = await ejecutar(async () => {
    const ids = idsArchivos(f.get("archivos"));
    if (!ids.length) throw new ErrorUsuario("Elija el PDF, los XML o la foto de la factura.");
    await consultar(async (tx) => {
      await tx.insertInto("compra_archivos").values(ids.map((archivo_id) => ({ compra_id: id, archivo_id }))).onConflict((oc) => oc.doNothing()).execute();
      const c = await tx.selectFrom("compras").select("factura_url").where("id", "=", id).executeTakeFirstOrThrow();
      if (!c.factura_url) await tx.updateTable("compras").set({ factura_url: rutaArchivo(ids[0]) }).where("id", "=", id).execute();
    });
    return {};
  });
  if (r.ok) revalidatePath(`/portal/compras/${id}`);
  return r;
}

/**
 * Una línea que entró como inventario pero es un activo (p. ej. 3 sillas de bebé): sale del inventario
 * (queda la salida con el motivo) y se crea un activo por unidad, ligado a esta misma factura.
 */
export async function pasarAActivos(lineaId: string): Promise<Resultado> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    const compraId = await consultar(async (tx) => {
      const l = await tx.selectFrom("compra_lineas as l").innerJoin("compras as c", "c.id", "l.compra_id")
        .select(["l.id", "l.tipo", "l.descripcion", "l.cantidad", "l.precio_unitario", "l.producto_id", "c.id as compra_id", "c.fuente_id", "c.fecha", "c.numero_factura"])
        .where("l.id", "=", lineaId).executeTakeFirst();
      if (!l) throw new ErrorUsuario("No se encontró esa línea de la factura.");
      if (l.tipo !== "consumible") throw new ErrorUsuario("Esta línea ya no está en el inventario.");
      const unidades = Number(l.cantidad);
      if (!Number.isInteger(unidades) || unidades < 1 || unidades > 200) throw new ErrorUsuario("Para pasarla a activos la cantidad debe ser un número entero de unidades (entre 1 y 200).");
      const motivo = `Pasado a activos (factura N.º ${l.numero_factura})`;
      if (l.producto_id) {
        await tx.insertInto("inventario_movimientos").values({ producto_id: l.producto_id, tipo: "salida", cantidad: unidades, compra_linea_id: l.id, motivo, entregado_a: "Activos" }).execute();
      }
      const n = await tx.updateTable("compra_lineas").set({ tipo: "activo" }).where("id", "=", l.id).returning("id").executeTakeFirst();
      if (!n) throw new ErrorUsuario("No tiene permiso para cambiar esta compra.");
      for (let u = 0; u < unidades; u++) {
        const { id } = await tx.insertInto("activos").values({
          tipo_bien: l.descripcion, fuente_id: l.fuente_id, fecha_adquisicion: l.fecha, costo: l.precio_unitario, compra_linea_id: l.id, origen: "formulario",
        }).returning("id").executeTakeFirstOrThrow();
        await tx.insertInto("activo_movimientos").values({ activo_id: id, tipo: "alta", fecha: l.fecha, motivo }).execute();
      }
      return l.compra_id;
    });
    revalidatePath(`/portal/compras/${compraId}`);
    revalidatePath("/portal/activos");
    revalidatePath("/portal/inventario", "layout");
    return {};
  });
  return r;
}

/** Elimina una compra (de prueba o mal ingresada) y lo que generó; solo dirección y superadmin (lo decide la base). */
export async function eliminarCompra(id: string): Promise<Resultado> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErrorUsuario("Compra no válida.");
    await consultar((tx) => sql`select eliminar_compra(${id}::uuid)`.execute(tx));
    return {};
  });
  if (r.ok) {
    revalidatePath("/portal/compras");
    revalidatePath("/portal/activos");
    revalidatePath("/portal/inventario", "layout");
    redirect("/portal/compras?eliminada=1");
  }
  return r;
}
