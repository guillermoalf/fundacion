"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/portal/sesion";
import { casilla, ejecutar, ErrorUsuario, entero, numero, texto, textoObligatorio, type Resultado } from "@/lib/portal/acciones";
import { hoyCR } from "@/lib/portal/formato";
import { sql } from "kysely";
import { movimientoPorConteo } from "@/lib/calculos/inventario";
import { normalizarUnidad, UNIDADES } from "@/lib/portal/unidades";

type R = Resultado | null;

export async function registrarMovimiento(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    const tipo = textoObligatorio(f, "tipo", "el tipo de movimiento");
    if (!["salida", "merma", "entrada"].includes(tipo)) throw new ErrorUsuario("Tipo de movimiento no válido.");
    const producto = entero(f, "producto_id");
    if (!producto) throw new ErrorUsuario("Elija el producto.");
    const cantidad = numero(f, "cantidad");
    if (!cantidad || cantidad <= 0) throw new ErrorUsuario("La cantidad debe ser mayor que cero.");
    const entregadoA = texto(f, "entregado_a");
    const motivo = texto(f, "motivo");
    if (tipo === "salida" && !entregadoA) throw new ErrorUsuario("Anote a quién se le entregó.");
    if (tipo === "merma" && !motivo) throw new ErrorUsuario("Anote el motivo (vencido, dañado…).");
    if (tipo === "entrada" && !motivo) throw new ErrorUsuario("Anote de dónde viene (por ejemplo, donación de…). Las compras se registran en Compras.");
    await consultar(async (tx) => {
      if (tipo !== "entrada") {
        const s = await tx.selectFrom("v_saldo_inventario").select(["saldo", "unidad"]).where("producto_id", "=", producto).executeTakeFirst();
        if (!s || Number(s.saldo) < cantidad) throw new ErrorUsuario(`No hay suficiente en inventario: quedan ${Number(s?.saldo ?? 0)} ${s?.unidad ?? ""}. Si entró algo sin registrar, regístrelo primero.`);
      }
      await tx.insertInto("inventario_movimientos").values({
        producto_id: producto, tipo: tipo as "salida" | "merma" | "entrada", cantidad, fecha: texto(f, "fecha") ?? hoyCR(),
        entregado_a: entregadoA, motivo, fecha_vencimiento: tipo === "entrada" ? texto(f, "fecha_vencimiento") : null,
      }).execute();
    });
    return {};
  });
  if (r.ok) revalidatePath("/portal/inventario");
  return r;
}

function datosProducto(f: FormData) {
  const minimo = numero(f, "stock_minimo") ?? 0;
  if (minimo < 0) throw new ErrorUsuario("El mínimo no puede ser negativo.");
  return {
    nombre: textoObligatorio(f, "nombre", "el nombre del producto"),
    categoria: textoObligatorio(f, "categoria", "la categoría"),
    unidad: normalizarUnidad(texto(f, "unidad")) ?? (() => { throw new ErrorUsuario("Escoja la unidad de la lista."); })(),
    proveedor_habitual_id: entero(f, "proveedor_habitual_id"),
    stock_minimo: minimo,
  };
}

export async function crearProducto(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    await consultar((tx) => tx.insertInto("productos").values(datosProducto(f)).execute());
    return {};
  });
  if (r.ok) {
    revalidatePath("/portal/inventario/productos");
    revalidatePath("/portal/proveedores", "layout");
  }
  return r;
}

export async function editarProducto(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const id = entero(f, "id")!;
  const r = await ejecutar(async () => {
    const n = await consultar((tx) => tx.updateTable("productos").set({ ...datosProducto(f), activo: casilla(f, "activo") }).where("id", "=", id).returning("id").executeTakeFirst());
    if (!n) throw new ErrorUsuario("No tiene permiso para editar productos.");
    return {};
  });
  if (r.ok) {
    revalidatePath("/portal/inventario");
    redirect(`/portal/inventario/productos/${id}?guardado=1`);
  }
  return r;
}

function datosCategoria(f: FormData) {
  const reporte = textoObligatorio(f, "reporte", "en cuál reporte sale");
  if (!["alimentos", "aseo", "ninguno"].includes(reporte)) throw new ErrorUsuario("Elija un reporte de la lista.");
  // Unidades que ofrece la categoría: ninguna marcada o todas = todas (null).
  const unidades = f.getAll("unidades").map(String).filter((u) => (UNIDADES as readonly string[]).includes(u));
  return { nombre: textoObligatorio(f, "nombre", "el nombre de la categoría"), reporte, unidades: unidades.length && unidades.length < UNIDADES.length ? unidades : null };
}

const SIN_PERMISO_CATEGORIAS = "Solo la dirección puede cambiar las categorías.";

export async function crearCategoria(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    const d = datosCategoria(f);
    const base = d.nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "categoria";
    await consultar(async (tx) => {
      const usados = new Set((await tx.selectFrom("categorias_producto").select("codigo").execute()).map((c) => c.codigo));
      let codigo = base;
      for (let i = 2; usados.has(codigo); i++) codigo = `${base}_${i}`;
      const n = await tx.insertInto("categorias_producto").values({ ...d, codigo }).returning("codigo").executeTakeFirst().catch((e) => {
        if (e?.code === "42501") throw new ErrorUsuario(SIN_PERMISO_CATEGORIAS);
        if (e?.code === "23505") throw new ErrorUsuario("Ya existe una categoría con ese nombre.");
        throw e;
      });
      if (!n) throw new ErrorUsuario(SIN_PERMISO_CATEGORIAS);
    });
    return {};
  });
  if (r.ok) revalidatePath("/portal/inventario", "layout");
  return r;
}

export async function editarCategoria(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const codigo = String(f.get("codigo"));
  const r = await ejecutar(async () => {
    const d = datosCategoria(f);
    await consultar(async (tx) => {
      const n = await tx.updateTable("categorias_producto").set({ ...d, activo: casilla(f, "activo") }).where("codigo", "=", codigo).returning("codigo").executeTakeFirst()
        .catch((e) => { if (e?.code === "23505") throw new ErrorUsuario("Ya existe una categoría con ese nombre."); throw e; });
      if (!n) throw new ErrorUsuario(SIN_PERMISO_CATEGORIAS);
    });
    return {};
  });
  if (r.ok) revalidatePath("/portal/inventario", "layout");
  return r;
}

/**
 * Conteo semanal por teléfono: por cada producto con cantidad escrita, compara con lo que había en el sistema a esa
 * fecha (se recalcula aquí, no se confía en la pantalla) y registra el consumo como salida (o un ajuste si queda más).
 */
export async function registrarConteoInventario(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    const fecha = texto(f, "fecha") ?? hoyCR();
    if (fecha > hoyCR()) throw new ErrorUsuario("La fecha del conteo no puede ser futura.");
    const informadoPor = texto(f, "informado_por");
    const contados: { producto: number; contado: number }[] = [];
    for (const [k, v] of f.entries()) {
      if (!k.startsWith("queda_") || typeof v !== "string" || v.trim() === "") continue;
      const contado = Number(v.replace(",", "."));
      if (!Number.isFinite(contado) || contado < 0) throw new ErrorUsuario("Revise las cantidades: deben ser números de cero en adelante.");
      contados.push({ producto: Number(k.slice(6)), contado });
    }
    if (!contados.length) throw new ErrorUsuario("Escriba cuánto queda de al menos un producto.");
    const { ajustes } = await consultar(async (tx) => {
      const ids = contados.map((c) => c.producto);
      const saldos = await tx.selectFrom("inventario_movimientos").select(["producto_id",
        sql<string>`sum(case when tipo in ('entrada','ajuste') then cantidad else -cantidad end)`.as("saldo")])
        .where("producto_id", "in", ids).where("fecha", "<=", fecha).groupBy("producto_id").execute();
      const saldo = new Map(saldos.map((s) => [s.producto_id, Number(s.saldo)]));
      const conteo = await tx.insertInto("conteos_inventario").values({ fecha, informado_por: informadoPor, notas: texto(f, "notas") }).returning("id").executeTakeFirstOrThrow();
      const etiqueta = `conteo del ${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;
      let ajustes = 0;
      for (const c of contados) {
        const enSistema = saldo.get(c.producto) ?? 0;
        await tx.insertInto("conteo_inventario_lineas").values({ conteo_id: conteo.id, producto_id: c.producto, en_sistema: enSistema, contado: c.contado }).execute();
        const m = movimientoPorConteo(enSistema, c.contado);
        if (!m) continue;
        if (m.tipo === "ajuste") ajustes++;
        await tx.insertInto("inventario_movimientos").values({
          producto_id: c.producto, tipo: m.tipo, cantidad: m.cantidad, fecha, conteo_id: conteo.id, entregado_a: informadoPor,
          motivo: m.tipo === "salida" ? `Consumo según ${etiqueta}` : `Quedaba más de lo registrado según ${etiqueta}: revise si falta registrar una compra`,
        }).execute();
      }
      return { ajustes };
    });
    return { productos: contados.length, ajustes };
  });
  if (r.ok) revalidatePath("/portal/inventario", "layout");
  return r;
}

/**
 * Elimina un producto (solo Dirección y superadmin; lo decide eliminar_producto() en la base). Si tiene compras,
 * pasan con sus movimientos al producto que se escoja (p. ej. un repetido creado por la factura electrónica).
 */
export async function eliminarProducto(_: R, f: FormData): Promise<R> {
  const { consultar } = await obtenerSesion();
  const id = entero(f, "id");
  const reemplazo = entero(f, "reemplazo");
  const r = await ejecutar(async () => {
    if (!id) throw new ErrorUsuario("Falta el producto.");
    await consultar((tx) => sql`select eliminar_producto(${id}::int, ${reemplazo}::int)`.execute(tx));
    return {};
  });
  if (r.ok) {
    revalidatePath("/portal/inventario", "layout");
    redirect(reemplazo ? `/portal/inventario/productos/${reemplazo}?guardado=1` : "/portal/inventario/productos");
  }
  return r;
}

/** Elimina un conteo semanal y deshace lo que cambió (solo dirección y superadmin; lo decide la base). */
export async function eliminarConteoInventario(id: string): Promise<Resultado> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErrorUsuario("Conteo no válido.");
    await consultar((tx) => sql`select eliminar_conteo_inventario(${id}::uuid)`.execute(tx));
    return {};
  });
  if (r.ok) {
    revalidatePath("/portal/inventario", "layout");
    redirect("/portal/inventario/conteo?eliminado=1");
  }
  return r;
}

/** Elimina una categoría de inventario (solo dirección; lo decide la base). Si tiene productos, pasan a `reemplazo`. */
export async function eliminarCategoriaProducto(codigo: string, reemplazo: string | null): Promise<Resultado> {
  const { consultar } = await obtenerSesion();
  const r = await ejecutar(async () => {
    await consultar((tx) => sql`select eliminar_categoria_producto(${codigo}, ${reemplazo})`.execute(tx));
    return {};
  });
  if (r.ok) revalidatePath("/portal/inventario", "layout");
  return r;
}
