import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { obtenerSesion } from "@/lib/portal/sesion";
import { fecha, hoyCR, mesLargo, rangoMes } from "@/lib/portal/formato";
import { resumenAsistencia, type EstadoAsistencia } from "@/lib/calculos/ninos";
import Encabezado from "../../../../_ui/Encabezado";
import SinPermiso from "../../../../_ui/SinPermiso";
import Tabla from "../../../../_ui/Tabla";
import Vacio from "../../../../_ui/Vacio";
import { estiloBoton, estiloTarjeta } from "../../../../_ui/estilos";

export const metadata: Metadata = { title: "Asistencia del niño" };

const ESTADO: Record<EstadoAsistencia, { texto: string; tono: "verde" | "rojo" | "gris" }> = {
  presente: { texto: "Llegó", tono: "verde" }, ausente: { texto: "No vino", tono: "rojo" }, justificada: { texto: "Justificada", tono: "gris" },
};
const DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Asistencia de un solo niño en un mes: cada día con lista, la hora de llegada y el motivo de las justificadas. */
export default async function AsistenciaNinoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mes?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { consultar, veNinos, esPersonal } = await obtenerSesion();
  if (!veNinos || esPersonal) return <SinPermiso que="el reporte de asistencia de los niños" />;
  const sp = await searchParams;
  const mes = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : hoyCR().slice(0, 7);
  const { desde, hasta } = rangoMes(mes);
  const d = await consultar(async (tx) => {
    const n = await tx.selectFrom("ninos").select(["id", "nombre", "apellidos"]).where("id", "=", id).executeTakeFirst();
    if (!n) return null;
    const marcas = await tx.selectFrom("asistencia_ninos").select(["fecha", "estado", "hora_llegada", "motivo"])
      .where("nino_id", "=", id).where("fecha", ">=", desde).where("fecha", "<=", hasta).orderBy("fecha").execute();
    return { n, marcas };
  });
  if (!d) notFound();
  const nombre = `${d.n.nombre} ${d.n.apellidos}`;
  const r = resumenAsistencia(d.marcas.map((m) => m.estado as EstadoAsistencia));

  return (
    <>
      <Encabezado
        migas={[{ etiqueta: "Niños y niñas", href: "/portal/ninos" }, { etiqueta: "Asistencia", href: `/portal/ninos/asistencia?mes=${mes}` }, { etiqueta: nombre }]}
        titulo={`Asistencia de ${nombre}`}
        descripcion={mesLargo(mes)}
        acciones={<a href={`/portal/ninos/asistencia/descargar?mes=${mes}&nino=${id}`} className={estiloBoton.primario}>Descargar Excel</a>}
      />
      <form className={`${estiloTarjeta} mb-6 flex flex-wrap items-end gap-3`}>
        <label className="w-full text-sm font-medium text-slate-700 sm:w-auto">Mes
          <input type="month" name="mes" defaultValue={mes} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-auto" />
        </label>
        <button className={estiloBoton.secundario}>Ver</button>
      </form>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Llegó", r.presentes, "text-emerald-700"], ["No vino", r.ausentes, "text-red-700"], ["Justificadas", r.justificadas, "text-slate-700"], ["Asistencia", r.porcentaje === null ? "—" : `${r.porcentaje} %`, "text-slate-900"]].map(([t, v, c]) => (
          <div key={String(t)} className={estiloTarjeta}><p className="text-sm text-slate-500">{t}</p><p className={`text-3xl font-bold ${c}`}>{v}</p></div>
        ))}
      </div>
      <Tabla
        id="asistencia-nino"
        columnas={[{ clave: "fecha", titulo: "Fecha" }, { clave: "dia", titulo: "Día" }, { clave: "estado", titulo: "Asistencia" }, { clave: "hora", titulo: "Hora de llegada" }, { clave: "motivo", titulo: "Motivo" }]}
        filtros={[{ clave: "estado", titulo: "Asistencia" }]}
        filas={d.marcas.map((m) => ({
          id: m.fecha,
          celdas: {
            fecha: fecha(m.fecha), dia: DIA[new Date(`${m.fecha}T12:00:00Z`).getUTCDay()],
            estado: { texto: ESTADO[m.estado as EstadoAsistencia].texto, tono: ESTADO[m.estado as EstadoAsistencia].tono, insignia: true },
            hora: m.hora_llegada ? String(m.hora_llegada).slice(0, 5) : { vacio: true }, motivo: m.motivo ?? { vacio: true },
          },
          orden: { fecha: m.fecha },
          filtros: { estado: ESTADO[m.estado as EstadoAsistencia].texto },
        }))}
        vacio={<Vacio titulo="Ese mes no tiene asistencia registrada." />}
      />
    </>
  );
}
