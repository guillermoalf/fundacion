import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { obtenerSesion, type Rol } from "@/lib/portal/sesion";
import { notificaciones, type Notificacion } from "@/lib/portal/notificaciones";
import { estiloBoton, estiloTarjeta } from "../_ui/estilos";

/** Accesos rápidos según el rol: solo lo que esa persona usa a diario. */
const ACCESOS: Record<Exclude<Rol, "personal">, { href: string; texto: string }[]> = {
  superadmin: [{ href: "/portal/ninos/lista", texto: "Pasar lista" }, { href: "/portal/compras/nueva", texto: "Registrar compra" }, { href: "/portal/ausencias", texto: "Registrar ausencia" }, { href: "/portal/reportes", texto: "Reportes" }],
  admin: [{ href: "/portal/ninos/lista", texto: "Pasar lista" }, { href: "/portal/compras/nueva", texto: "Registrar compra" }, { href: "/portal/ausencias", texto: "Registrar ausencia" }, { href: "/portal/reportes", texto: "Reportes" }],
  coordinacion: [{ href: "/portal/ninos/lista", texto: "Pasar lista" }, { href: "/portal/compras/nueva", texto: "Registrar compra" }, { href: "/portal/inventario/movimiento", texto: "Entrega de inventario" }, { href: "/portal/ausencias", texto: "Registrar ausencia" }],
  contabilidad: [{ href: "/portal/compras/nueva", texto: "Registrar compra" }, { href: "/portal/planilla", texto: "Planilla" }, { href: "/portal/reportes", texto: "Reportes" }],
  auditor: [{ href: "/portal/reportes", texto: "Reportes" }, { href: "/portal/activos", texto: "Activos" }, { href: "/portal/bitacora", texto: "Bitácora" }],
};

export default async function PortalInicio() {
  const { perfil, consultar, puedeEscribir, esPersonal, veNotasNinos, esAdmin } = await obtenerSesion();
  // El personal (maestras, cuidadoras) solo pasa lista: entra directo a esa pantalla.
  if (esPersonal || !perfil) redirect("/portal/ninos/lista");

  const d = await consultar(async (tx) => {
    const [avisos, pendientesActivos, sinUbicacion, borradores] = await Promise.all([
      notificaciones(tx, { veNotasNinos, esAdmin, esPersonal }),
      puedeEscribir ? tx.selectFrom("v_activos_alertas").select(({ fn }) => fn.count<number>("activo_id").distinct().as("n")).executeTakeFirstOrThrow() : null,
      puedeEscribir ? tx.selectFrom("activos").select(({ fn }) => fn.countAll<number>().as("n")).where("ubicacion_id", "is", null).where("estado", "<>", "dado_de_baja").executeTakeFirstOrThrow() : null,
      tx.selectFrom("planillas").select(({ fn }) => fn.countAll<number>().as("n")).where("estado", "=", "borrador").executeTakeFirstOrThrow(),
    ]);
    return { avisos, pendientesActivos: Number(pendientesActivos?.n ?? 0), sinUbicacion: Number(sinUbicacion?.n ?? 0), borradores: Number(borradores.n) };
  });

  // «Por hacer»: lo urgente primero (rojo), luego lo demás.
  const porHacer: Notificacion[] = [...d.avisos];
  if (d.borradores) porHacer.push({ clave: "planilla", tono: "ambar", href: "/portal/planilla", cantidad: d.borradores, titulo: "Planilla en borrador", detalle: "Revisarla y aprobarla" });
  if (d.sinUbicacion) porHacer.push({ clave: "ubicacion", tono: "ambar", href: "/portal/pendientes?tipo=Sin%20ubicaci%C3%B3n", cantidad: d.sinUbicacion, titulo: "Activos sin ubicación", detalle: "Asignar dónde están para el conteo y los reportes" });
  if (d.pendientesActivos) porHacer.push({ clave: "activos", tono: "ambar", href: "/portal/pendientes", cantidad: d.pendientesActivos, titulo: "Activos con datos por completar", detalle: "Placa, fecha, costo, categoría o factura" });
  porHacer.sort((a, b) => (a.tono === b.tono ? 0 : a.tono === "rojo" ? -1 : 1));

  const fechaHoy = new Intl.DateTimeFormat("es-CR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Costa_Rica" }).format(new Date()).replace(/^./, (c) => c.toUpperCase());

  return (
    <>
      <header className="mb-6">
        <p className="text-base text-slate-500">{fechaHoy}</p>
        <h1 className="text-3xl font-bold">Hola, {perfil.nombre.split(" ")[0]}</h1>
      </header>

      <div className="max-w-3xl">
        <section className={estiloTarjeta}>
          <h2 className="text-lg font-semibold text-slate-700">Por hacer</h2>
          {porHacer.length === 0 ? (
            <p className="mt-4 flex items-center gap-2 text-base text-emerald-700"><CheckCircle2 aria-hidden className="h-6 w-6" /> Todo al día.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {porHacer.map((p) => (
                <li key={p.clave}>
                  <Link href={p.href} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
                    <span className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2 text-base font-bold ${p.tono === "rojo" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>{p.cantidad}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-800">{p.titulo}</span>
                      <span className="block text-sm text-slate-500">{p.detalle}</span>
                    </span>
                    <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-slate-700">Accesos rápidos</h2>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          {ACCESOS[perfil.rol as Exclude<Rol, "personal">].map((a) => <Link key={a.href} href={a.href} className={`${estiloBoton.secundario} justify-center text-center`}>{a.texto}</Link>)}
        </div>
      </section>
    </>
  );
}
