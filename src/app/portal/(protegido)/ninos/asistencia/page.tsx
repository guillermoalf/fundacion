import type { Metadata } from "next";
import { obtenerSesion } from "@/lib/portal/sesion";
import { hoyCR, mesLargo } from "@/lib/portal/formato";
import { resumenAsistencia } from "@/lib/calculos/ninos";
import TablaAsistencia from "./TablaAsistencia";
import { asistenciaDelMes, PRIVADO, SUBSIDIOS_NINOS } from "@/lib/portal/ninos";
import Encabezado from "../../../_ui/Encabezado";
import SinPermiso from "../../../_ui/SinPermiso";
import { estiloBoton, estiloTarjeta } from "../../../_ui/estilos";
import { alfa } from "@/lib/db/orden";

export const metadata: Metadata = { title: "Asistencia de niños" };


export default async function AsistenciaNinosPage({ searchParams }: { searchParams: Promise<{ mes?: string; fuente?: string; aula?: string }> }) {
  const { consultar, veNinos, esPersonal } = await obtenerSesion();
  if (!veNinos || esPersonal) return <SinPermiso que="el reporte de asistencia de los niños" />;
  const sp = await searchParams;
  const hoy = hoyCR();
  const mes = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : hoy.slice(0, 7);
  const fuente = sp.fuente || null;
  const aula = sp.aula ? Number(sp.aula) || null : null;
  const d = await consultar(async (tx) => ({
    ...(await asistenciaDelMes(tx, mes, { fuente, aula })),
    fuentes: await tx.selectFrom("fuentes_financiamiento").select(["codigo", "nombre"]).where("codigo", "in", SUBSIDIOS_NINOS).orderBy("id").execute(),
    aulas: await tx.selectFrom("ubicaciones").select(["id", "nombre"]).orderBy(alfa("nombre")).execute(),
  }));
  const general = resumenAsistencia(d.filas.flatMap((f) => Object.values(f.porDia)));
  const qs = new URLSearchParams({ mes, ...(fuente ? { fuente } : {}), ...(aula ? { aula: String(aula) } : {}) }).toString();

  return (
    <>
      <Encabezado
        migas={[{ etiqueta: "Niños y niñas", href: "/portal/ninos" }, { etiqueta: "Asistencia" }]}
        titulo={`Asistencia de ${mesLargo(mes)}`}
        descripcion={d.dias.length ? `${d.filas.length} niños · ${d.dias.length} días con lista · asistencia general ${general.porcentaje ?? 0} %` : "Este mes todavía no se ha pasado lista."}
        acciones={<a href={`/portal/ninos/asistencia/descargar?${qs}`} className={estiloBoton.primario}>Descargar Excel</a>}
      />
      <form className={`${estiloTarjeta} mb-6 flex flex-wrap items-end gap-3`}>
        <label className="w-full text-sm font-medium text-slate-700 sm:w-auto">Mes
          <input type="month" name="mes" defaultValue={mes} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-auto" />
        </label>
        <label className="w-full text-sm font-medium text-slate-700 sm:w-auto">Subsidio
          <select name="fuente" defaultValue={fuente ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-auto">
            <option value="">Todos</option>
            {d.fuentes.map((f) => <option key={f.codigo} value={f.codigo}>{f.codigo} · {f.nombre}</option>)}
            <option value={PRIVADO}>{PRIVADO}</option>
          </select>
        </label>
        <label className="w-full text-sm font-medium text-slate-700 sm:w-auto">Aula
          <select name="aula" defaultValue={aula ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-auto">
            <option value="">Todas</option>
            {d.aulas.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </label>
        <button className={estiloBoton.secundario}>Ver</button>
      </form>

      {d.filas.length === 0 ? <p className="text-slate-600">No hay niños con esos filtros.</p> : (
        <TablaAsistencia dias={d.dias} mes={mes} filas={d.filas.map((f) => ({ id: f.id, nombre: f.nombre, porDia: f.porDia, ...resumenAsistencia(Object.values(f.porDia)) }))} />
      )}
      <p className="mt-3 text-sm text-slate-500">P = llegó · A = no vino · J = ausencia justificada. Solo aparecen los días en que se pasó lista.</p>
    </>
  );
}
