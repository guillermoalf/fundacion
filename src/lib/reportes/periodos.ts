/** Sin base de datos ni alias: se prueba aparte. */
/** Atajos de período para los reportes (semana pasada de lunes a domingo, este mes, mes pasado, últimos 2 meses). */
export function periodosRapidos(hoy: string) {
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const mas = (s: string, dias: number) => { const x = d(s); x.setUTCDate(x.getUTCDate() + dias); return iso(x); };
  const diaSemana = (d(hoy).getUTCDay() + 6) % 7; // lunes = 0
  const lunesEsta = mas(hoy, -diaSemana);
  const mes = hoy.slice(0, 7);
  const anterior = iso(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 2, 1))).slice(0, 7);
  const haceDos = iso(new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 3, Number(hoy.slice(8, 10)) + 1)));
  return [
    { texto: "Esta semana", desde: lunesEsta, hasta: hoy },
    { texto: "Semana pasada", desde: mas(lunesEsta, -7), hasta: mas(lunesEsta, -1) },
    { texto: "Este mes", desde: `${mes}-01`, hasta: hoy },
    { texto: "Mes pasado", desde: `${anterior}-01`, hasta: mas(`${mes}-01`, -1) },
    { texto: "Últimos 2 meses", desde: haceDos, hasta: hoy },
  ];
}
