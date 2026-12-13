import { conUsuario } from "@/lib/db";
import { obtenerUsuario } from "@/lib/portal/sesion";
import { XLSX_MIME } from "@/lib/export/auxiliarPani";
import { generarReporteTabla } from "@/lib/export/reporteTabla";
import { detalleConteo } from "@/lib/portal/conteos";
import { fecha, fechaHora } from "@/lib/portal/formato";

/** Excel del reporte de un conteo semanal. Ruta sin punto y con revisión de sesión. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await obtenerUsuario();
  if (!usuario) return new Response("Inicie sesión.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("No encontrado", { status: 404 });
  const d = await conUsuario(usuario.id, (tx) => detalleConteo(tx, id));
  if (!d) return new Response("No encontrado o sin permiso.", { status: 404 });
  const c = d.conteo;
  const buf = await generarReporteTabla({
    hoja: "Conteo", titulo: `Conteo de inventario del ${fecha(c.fecha)}`,
    subtitulo: [c.informado_por ? `Informó: ${c.informado_por}` : null, c.digito ? `Digitó: ${c.digito}` : null, `Guardado el ${fechaHora(c.creado_en)}`].filter(Boolean).join(" · "),
    columnas: [{ titulo: "Producto", ancho: 34 }, { titulo: "Categoría", ancho: 22 }, { titulo: "Unidad", ancho: 10 },
      { titulo: "Antes del conteo", ancho: 16, tipo: "numero" }, { titulo: "Quedó", ancho: 12, tipo: "numero" },
      { titulo: "Diferencia", ancho: 12, tipo: "numero" }, { titulo: "Qué se registró", ancho: 22 }],
    secciones: [{ titulo: null, filas: d.lineas.map((l) => [l.nombre, l.categoria, l.unidad, l.antes, l.quedo, l.diferencia, l.registro]) }],
  });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": XLSX_MIME, "Content-Disposition": `attachment; filename="Conteo_${c.fecha}.xlsx"`, "Cache-Control": "no-store" },
  });
}
