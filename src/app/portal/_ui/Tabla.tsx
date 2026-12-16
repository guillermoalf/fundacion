"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Columns3, ArrowUp, ArrowDown, ChevronDown, Info, X } from "lucide-react";
import { Falta, Insignia, type Tono } from "./Insignias";
import { estiloInput } from "./estilos";
import Vacio from "./Vacio";
import { guardarPreferenciaTabla, leerPreferenciaTabla, type PreferenciaTabla } from "./preferencias";

/**
 * Contenido de una celda. Todo es serializable (la página del servidor arma las filas ya formateadas):
 *   null → insignia "Falta" (dato faltante, nunca se inventa)
 *   { insignia, tono } → etiqueta de color · { texto, href } → enlace
 *   `detalle` → segunda línea pequeña (p. ej. el desglose del IVA) · `extra` → marca de color al lado (p. ej. ↑ 8 %)
 */
export type Celda =
  | string | number | null
  | { texto: string; href?: string; tono?: Tono; insignia?: boolean; detalle?: string; extra?: { texto: string; tono: Tono }; ayuda?: string[]; color?: string }
  | { vacio: true };

/** `oculta`: no se ve hasta que la persona la agregue en «Columnas». */
export type Columna = { clave: string; titulo: string; alinear?: "derecha"; ocultarEnMovil?: boolean; oculta?: boolean };
export type Fila = {
  id: string | number;
  celdas: Record<string, Celda>;
  /** valores para ordenar y para los filtros por rango (número o fecha "YYYY-MM-DD"); si falta se usa el texto de la celda */
  orden?: Record<string, string | number | null>;
  /** valor de cada filtro para esta fila */
  filtros?: Record<string, string>;
  href?: string;
};
export type Filtro = { clave: string; titulo: string; opciones?: string[] };

const textoCelda = (c: Celda): string => {
  if (c === null) return "";
  if (typeof c === "string" || typeof c === "number") return String(c);
  if ("vacio" in c) return "";
  return c.texto;
};

const COLOR_EXTRA: Record<Tono, string> = { gris: "text-slate-500", verde: "text-emerald-700", ambar: "text-amber-700", rojo: "text-red-700", azul: "text-sky-700" };

/** Insignia con una lista que se ve al pasar el mouse o al tocarla. Va «fija» en la pantalla para que el borde de la tabla no la corte. */
export function CeldaConAyuda({ texto, tono, ayuda, href }: { texto: string; tono?: Tono; ayuda: string[]; href?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const abrir = (e: React.SyntheticEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(r.left, window.innerWidth - 336)), y: r.bottom + 6 });
  };
  const lista = pos && (
    <span role="tooltip" style={{ left: pos.x, top: pos.y }} className="pointer-events-none fixed z-50 w-max max-w-xs rounded-xl bg-slate-900 px-3 py-2 text-sm text-white shadow-lg">
      <ul className="space-y-0.5">{ayuda.map((x) => <li key={x}>• {x}</li>)}</ul>
    </span>
  );
  // Con enlace: el texto lleva a la ficha y la «i» muestra la lista.
  if (href) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Link href={href} className="font-medium text-sky-700 hover:underline">{texto}</Link>
        <span className="inline-flex cursor-help text-sky-700" tabIndex={0} aria-label={ayuda.join(", ")}
          onMouseEnter={abrir} onFocus={abrir} onClick={(e) => (pos ? setPos(null) : abrir(e))} onMouseLeave={() => setPos(null)} onBlur={() => setPos(null)}>
          <Info aria-hidden className="h-4 w-4" />
        </span>
        {lista}
      </span>
    );
  }
  return (
    <span className="inline-block" tabIndex={0} aria-label={`${texto}: ${ayuda.join(", ")}`}
      onMouseEnter={abrir} onFocus={abrir} onClick={(e) => (pos ? setPos(null) : abrir(e))} onMouseLeave={() => setPos(null)} onBlur={() => setPos(null)}>
      <span className="cursor-help"><Insignia tono={tono}>{texto}</Insignia></span>
      {pos && (
        <span role="tooltip" style={{ left: pos.x, top: pos.y }} className="pointer-events-none fixed z-50 w-max max-w-xs rounded-xl bg-slate-900 px-3 py-2 text-sm text-white shadow-lg">
          <ul className="space-y-0.5">{ayuda.map((x) => <li key={x}>• {x}</li>)}</ul>
        </span>
      )}
    </span>
  );
}

/** Etiqueta con un color propio (p. ej. cada ubicación con el suyo). */
export function Etiqueta({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium text-slate-800" style={{ background: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}66` }}>
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}

/** Botón de un filtro que abre su lista debajo (en el celular, centrada en la pantalla). Se cierra al tocar fuera. */
function Desplegable({ etiqueta, valor, children }: { etiqueta: string; valor: string | null; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", esc); };
  }, [abierto]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}
        className={`inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border px-4 py-2 text-base font-medium ${valor ? "border-sky-500 bg-sky-50 text-sky-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
        <span className="truncate">{etiqueta}{valor ? <>: <span className="font-semibold">{valor}</span></> : null}</span>
        <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 transition-transform ${abierto ? "rotate-180" : ""}`} />
      </button>
      {abierto && <button type="button" aria-label="Cerrar" onClick={() => setAbierto(false)} className="fixed inset-0 z-30 bg-slate-900/30 sm:hidden" />}
      {abierto && (
        // Computadora: debajo del botón. Celular: hoja que sube desde abajo, a lo ancho de la pantalla.
        <div className="absolute left-0 top-full z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:max-h-[80vh] max-sm:w-auto max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-8">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">{etiqueta}</p>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>
          {children}
        </div>
      )}
    </div>
  );
}

/** Lista de opciones con casillas; con muchas opciones trae su propio buscador. */
function OpcionesFiltro({ opciones, elegidas, cambiar }: { opciones: string[]; elegidas: string[]; cambiar: (v: string[]) => void }) {
  const [buscar, setBuscar] = useState("");
  const visibles = buscar ? opciones.filter((o) => sinTildes(o).includes(sinTildes(buscar))) : opciones;
  return (
    <div className="space-y-2">
      {opciones.length > 8 && <input type="search" aria-label="Buscar opción" placeholder="Buscar…" value={buscar} onChange={(e) => setBuscar(e.target.value)} className={estiloInput} />}
      <div className="max-h-72 space-y-0.5 overflow-y-auto">
        {visibles.map((o) => {
          const sel = elegidas.includes(o);
          return (
            <label key={o} className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-base ${sel ? "bg-sky-50" : "hover:bg-slate-50"}`}>
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={sel} onChange={() => cambiar(sel ? elegidas.filter((y) => y !== o) : [...elegidas, o])} />
              <span>{o}</span>
            </label>
          );
        })}
        {visibles.length === 0 && <p className="px-2 py-2 text-slate-500">Nada coincide.</p>}
      </div>
      {elegidas.length > 0 && <button type="button" onClick={() => cambiar([])} className="text-sm font-medium text-sky-700 hover:underline">Limpiar</button>}
    </div>
  );
}

function VerCelda({ c, href }: { c: Celda; href?: string }) {
  if (c === null) return <Falta />;
  if (typeof c === "string" || typeof c === "number") return href ? <Link href={href} className="font-medium text-sky-700 hover:underline">{c}</Link> : <>{c}</>;
  if ("vacio" in c) return <span className="text-slate-400">—</span>;
  const enlace = c.href ?? href;
  // `ayuda`: lista que aparece al pasar el mouse (o al tocar, en el celular) sobre la celda.
  if (c.color) return <Etiqueta color={c.color}>{c.texto}</Etiqueta>;
  if (c.ayuda?.length) return <CeldaConAyuda texto={c.texto} tono={c.tono} ayuda={c.ayuda} href={c.href} />;
  const principal = c.insignia || (c.tono && !c.extra && !c.detalle)
    ? <Insignia tono={c.tono}>{c.texto}</Insignia>
    : enlace ? <Link href={enlace} className="font-medium text-sky-700 hover:underline">{c.texto}</Link> : <>{c.texto}</>;
  if (!c.extra && !c.detalle) return principal;
  return (
    <span className="inline-block">
      <span className="whitespace-nowrap">
        {principal}
        {c.extra && <span className={`ml-1.5 text-sm font-semibold ${COLOR_EXTRA[c.extra.tono]}`}>{c.extra.texto}</span>}
      </span>
      {c.detalle && <span className="block text-xs text-slate-500">{c.detalle}</span>}
    </span>
  );
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esFecha = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

/**
 * Lista con el mismo formato en todo el portal (estilo ServiceNow): buscar, filtrar por varias cosas a la vez
 * (incluidos rangos de números y fechas), ordenar y elegir qué columnas ver y en qué orden. Las columnas y el orden
 * se guardan por usuario (cada quien ve sus listas como las dejó, en cualquier computadora).
 */
export default function Tabla({
  columnas, filas, filtros = [], porPagina = 25, buscador = true, vacio, enlaceEn, id, numerar = false,
  rangos: columnasRango = [],
}: {
  columnas: Columna[];
  filas: Fila[];
  filtros?: Filtro[];
  porPagina?: number;
  buscador?: boolean;
  vacio?: ReactNode;
  /** columna donde va el enlace de la fila (por defecto la primera visible) */
  enlaceEn?: string;
  /** identifica la lista para guardar las preferencias (por defecto, la dirección de la página) */
  id?: string;
  /** muestra el número de cada fila (1, 2, 3…) según el orden y los filtros actuales */
  numerar?: boolean;
  /** columnas que se filtran por rango «desde–hasta» (números o fechas); ninguna si no se indica */
  rangos?: string[];
}) {
  const pathname = usePathname();
  const idTabla = id ?? pathname;
  const porDefecto = useMemo(() => columnas.filter((c) => !c.oculta).map((c) => c.clave), [columnas]);
  const [visibles, setVisibles] = useState<string[]>(porDefecto);
  const [busqueda, setBusqueda] = useState("");
  const [valoresFiltro, setValoresFiltro] = useState<Record<string, string[]>>({});
  const [rangos, setRangos] = useState<Record<string, { desde: string; hasta: string }>>({});
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState<{ clave: string; asc: boolean } | null>(null);
  const [panel, setPanel] = useState<"filtros" | "columnas" | null>(null);
  const cargado = useRef(false);

  // Búsqueda, filtros, orden de la vista y página se recuerdan en esta pestaña del navegador: al entrar a un registro
  // y volver (atrás, migas o después de eliminar), la lista aparece como se dejó.
  const claveVista = `fcf:lista:${pathname}:${idTabla}`;
  const [restaurada, setRestaurada] = useState(false);
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(claveVista) ?? "null");
      if (v) {
        if (typeof v.busqueda === "string") setBusqueda(v.busqueda);
        if (v.valoresFiltro && typeof v.valoresFiltro === "object") setValoresFiltro(v.valoresFiltro);
        if (v.rangos && typeof v.rangos === "object") setRangos(v.rangos);
        if (Number.isInteger(v.pagina) && v.pagina > 0) setPagina(v.pagina);
      }
    } catch { /* sin almacenamiento: se empieza de cero */ }
    setRestaurada(true);
  }, [claveVista]);
  useEffect(() => {
    if (!restaurada) return;
    try { sessionStorage.setItem(claveVista, JSON.stringify({ busqueda, valoresFiltro, rangos, pagina })); } catch { /* sin almacenamiento */ }
  }, [claveVista, restaurada, busqueda, valoresFiltro, rangos, pagina]);

  // Preferencias del usuario (columnas y orden).
  useEffect(() => {
    let vivo = true;
    leerPreferenciaTabla(idTabla).then((p) => {
      if (!vivo) return;
      if (p?.columnas?.length) {
        const existentes = p.columnas.filter((c) => columnas.some((x) => x.clave === c));
        if (existentes.length) setVisibles(existentes);
      }
      if (p?.orden && columnas.some((x) => x.clave === p.orden!.clave)) setOrden(p.orden);
      cargado.current = true;
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idTabla]);

  const guardar = useRef<ReturnType<typeof setTimeout> | null>(null);
  function persistir(p: PreferenciaTabla) {
    cargado.current = true;
    if (guardar.current) clearTimeout(guardar.current);
    guardar.current = setTimeout(() => void guardarPreferenciaTabla(idTabla, p), 600);
  }
  const cambiarVisibles = (v: string[]) => { setVisibles(v); persistir({ columnas: v, orden }); };
  const cambiarOrden = (o: { clave: string; asc: boolean } | null) => { setOrden(o); persistir({ columnas: visibles, orden: o }); };

  const columnasVisibles = visibles.map((k) => columnas.find((c) => c.clave === k)).filter((c): c is Columna => !!c);
  const colEnlace = enlaceEn && visibles.includes(enlaceEn) ? enlaceEn : columnasVisibles[0]?.clave;

  const opcionesFiltro = useMemo(
    () => Object.fromEntries(filtros.map((f) => [f.clave, f.opciones ?? [...new Set(filas.map((x) => x.filtros?.[f.clave]).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "es"))])),
    [filtros, filas],
  );

  // Columnas que admiten rango: todos sus valores de `orden` son números, o todos son fechas.
  const tiposRango = useMemo(() => {
    const r: Record<string, "numero" | "fecha"> = {};
    for (const c of columnas.filter((x) => columnasRango.includes(x.clave))) {
      const vals = filas.map((f) => f.orden?.[c.clave]).filter((v) => v !== null && v !== undefined && v !== "");
      if (vals.length < 2) continue;
      if (vals.every((v) => typeof v === "number")) r[c.clave] = "numero";
      else if (vals.every(esFecha)) r[c.clave] = "fecha";
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnas, filas, columnasRango.join(",")]);

  const resultado = useMemo(() => {
    const q = sinTildes(busqueda.trim());
    let r = filas.filter((f) => {
      // Solo se busca en las columnas que se ven (una oculta como «Categoría» hacía aparecer filas sin explicación).
      if (q && !sinTildes(visibles.map((k) => textoCelda(f.celdas[k] ?? null)).join(" ")).includes(q)) return false;
      for (const [k, vs] of Object.entries(valoresFiltro)) if (vs.length && !vs.includes(f.filtros?.[k] ?? "")) return false;
      for (const [k, { desde, hasta }] of Object.entries(rangos)) {
        if (!desde && !hasta) continue;
        const v = f.orden?.[k];
        if (v === null || v === undefined || v === "") return false;
        if (tiposRango[k] === "numero") {
          if (desde !== "" && (v as number) < Number(desde)) return false;
          if (hasta !== "" && (v as number) > Number(hasta)) return false;
        } else {
          const d = String(v).slice(0, 10);
          if (desde && d < desde) return false;
          if (hasta && d > hasta) return false;
        }
      }
      return true;
    });
    if (orden) {
      const valor = (f: Fila) => f.orden?.[orden.clave] ?? textoCelda(f.celdas[orden.clave] ?? null);
      r = [...r].sort((a, b) => {
        const va = valor(a), vb = valor(b);
        if (va === vb) return 0;
        if (va === null || va === "") return 1;
        if (vb === null || vb === "") return -1;
        const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es", { numeric: true });
        return orden.asc ? cmp : -cmp;
      });
    }
    return r;
  }, [filas, busqueda, valoresFiltro, rangos, orden, tiposRango, visibles]);

  const paginas = Math.max(1, Math.ceil(resultado.length / porPagina));
  const actual = Math.min(pagina, paginas);
  const enPagina = resultado.slice((actual - 1) * porPagina, actual * porPagina);

  const chips: { texto: string; quitar: () => void }[] = [
    ...Object.entries(valoresFiltro).flatMap(([k, vs]) => vs.map((v) => ({
      texto: `${filtros.find((f) => f.clave === k)?.titulo ?? k}: ${v}`,
      quitar: () => setValoresFiltro((x) => ({ ...x, [k]: (x[k] ?? []).filter((y) => y !== v) })),
    }))),
    ...Object.entries(rangos).filter(([, r]) => r.desde || r.hasta).map(([k, r]) => ({
      texto: `${columnas.find((c) => c.clave === k)?.titulo ?? k}: ${r.desde ? `desde ${r.desde}` : ""}${r.desde && r.hasta ? " " : ""}${r.hasta ? `hasta ${r.hasta}` : ""}`,
      quitar: () => setRangos((x) => ({ ...x, [k]: { desde: "", hasta: "" } })),
    })),
  ];
  const hayFiltros = busqueda !== "" || chips.length > 0;
  const quitarTodo = () => { setBusqueda(""); setValoresFiltro({}); setRangos({}); setPagina(1); };

  if (filas.length === 0) return <>{vacio ?? <Vacio titulo="Todavía no hay nada aquí." />}</>;

  const botonBarra = (activo: boolean) =>
    `inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 text-base font-medium ${activo ? "border-sky-500 bg-sky-50 text-sky-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`;
  const hayPanelFiltros = filtros.length > 0 || Object.keys(tiposRango).length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {buscador && (
          <input type="search" placeholder="Buscar…" aria-label="Buscar" value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} className={`${estiloInput} max-w-xs`} />
        )}
        <button type="button" className={botonBarra(panel === "columnas")} aria-expanded={panel === "columnas"} onClick={() => setPanel((p) => (p === "columnas" ? null : "columnas"))}>
          <Columns3 aria-hidden className="h-4 w-4" /> Columnas
        </button>
      </div>

      {hayPanelFiltros && (
        // Un botón por filtro, con lo elegido a la vista («Ubicación: Aula 1»); al tocarlo se abre solo esa lista.
        <div className="flex flex-wrap items-center gap-2">
          {filtros.map((f) => {
            const sel = valoresFiltro[f.clave] ?? [];
            return (
              <Desplegable key={f.clave} etiqueta={f.titulo} valor={sel.length === 1 ? sel[0] : sel.length > 1 ? `${sel.length} elegidos` : null}>
                <OpcionesFiltro opciones={opcionesFiltro[f.clave]} elegidas={sel}
                  cambiar={(v) => { setValoresFiltro((x) => ({ ...x, [f.clave]: v })); setPagina(1); }} />
              </Desplegable>
            );
          })}
          {Object.entries(tiposRango).map(([k, tipo]) => {
            const c = columnas.find((x) => x.clave === k)!;
            const v = rangos[k] ?? { desde: "", hasta: "" };
            const poner = (campo: "desde" | "hasta", valor: string) => { setRangos((x) => ({ ...x, [k]: { ...v, [campo]: valor } })); setPagina(1); };
            const ver = (x: string) => (tipo === "fecha" ? x.split("-").reverse().join("/") : Number(x).toLocaleString("es-CR"));
            const valor = v.desde && v.hasta ? `${ver(v.desde)} – ${ver(v.hasta)}` : v.desde ? `desde ${ver(v.desde)}` : v.hasta ? `hasta ${ver(v.hasta)}` : null;
            return (
              <Desplegable key={k} etiqueta={c.titulo} valor={valor}>
                <div className="space-y-3">
                  {(["desde", "hasta"] as const).map((campo) => (
                    <label key={campo} className="block space-y-1">
                      <span className="text-sm font-medium text-slate-700">{campo === "desde" ? "Desde" : "Hasta"}</span>
                      <input aria-label={`${c.titulo} ${campo}`} type={tipo === "fecha" ? "date" : "number"} inputMode="decimal" value={v[campo]}
                        onChange={(e) => poner(campo, e.target.value)} className={estiloInput} placeholder={tipo === "numero" ? "₡" : undefined} />
                    </label>
                  ))}
                  {valor && <button type="button" onClick={() => setRangos((x) => ({ ...x, [k]: { desde: "", hasta: "" } }))} className="text-sm font-medium text-sky-700 hover:underline">Limpiar</button>}
                </div>
              </Desplegable>
            );
          })}
        </div>
      )}

      {panel === "columnas" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-600">Marque las columnas que quiere ver y ordénelas con las flechas. Se guarda para su usuario.</p>
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {[...columnasVisibles, ...columnas.filter((c) => !visibles.includes(c.clave))].map((c) => {
              const i = visibles.indexOf(c.clave);
              const mover = (d: number) => {
                const n = [...visibles];
                [n[i], n[i + d]] = [n[i + d], n[i]];
                cambiarVisibles(n);
              };
              return (
                <li key={c.clave} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-1.5">
                  <label className="flex items-center gap-2 text-base">
                    <input type="checkbox" className="h-4 w-4" checked={i >= 0} disabled={i >= 0 && visibles.length === 1}
                      onChange={() => cambiarVisibles(i >= 0 ? visibles.filter((x) => x !== c.clave) : [...visibles, c.clave])} />
                    {c.titulo}
                  </label>
                  {i >= 0 && (
                    <span className="flex gap-1">
                      <button type="button" aria-label={`Subir ${c.titulo}`} disabled={i === 0} onClick={() => mover(-1)} className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Bajar ${c.titulo}`} disabled={i === visibles.length - 1} onClick={() => mover(1)} className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { cambiarVisibles(porDefecto); cambiarOrden(null); }} className="rounded-xl px-3 py-2 font-medium text-slate-600 hover:bg-slate-100">Restablecer</button>
            <button type="button" onClick={() => setPanel(null)} className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700">Listo</button>
          </div>
        </div>
      )}

      <p className="text-sm text-slate-500" aria-live="polite">
        {hayFiltros ? `${resultado.length} de ${filas.length}` : `${filas.length} en total`}
        {hayFiltros && <button type="button" onClick={quitarTodo} className="ml-2 font-medium text-sky-700 hover:underline">Quitar filtros</button>}
      </p>

      {resultado.length === 0 ? (
        <Vacio titulo="Nada coincide con la búsqueda o los filtros." />
      ) : (
        <>
          {/* Computadora: tabla */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <table className="w-full text-left text-base">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                <tr>
                  {numerar && <th scope="col" className="w-12 px-4 py-3 text-right font-semibold">#</th>}
                  {columnasVisibles.map((c) => (
                    <th key={c.clave} scope="col" className={`px-4 py-3 font-semibold ${c.alinear === "derecha" ? "text-right" : ""}`}>
                      <button type="button" className="hover:text-slate-900"
                        onClick={() => cambiarOrden({ clave: c.clave, asc: orden?.clave === c.clave ? !orden.asc : true })}>
                        {c.titulo}
                        {orden?.clave === c.clave && <span aria-hidden="true"> {orden.asc ? "▲" : "▼"}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enPagina.map((f, i) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    {numerar && <td className="px-4 py-3 text-right align-top tabular-nums text-slate-500">{(actual - 1) * porPagina + i + 1}</td>}
                    {columnasVisibles.map((c) => (
                      <td key={c.clave} className={`px-4 py-3 align-top ${c.alinear === "derecha" ? "text-right tabular-nums" : ""}`}>
                        <VerCelda c={f.celdas[c.clave] ?? { vacio: true }} href={c.clave === colEnlace ? f.href : undefined} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: tarjetas */}
          <ul className="space-y-3 md:hidden">
            {enPagina.map((f, i) => (
              <li key={f.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                {numerar && <p className="mb-1 text-sm font-semibold text-slate-500">N.º {(actual - 1) * porPagina + i + 1}</p>}
                <dl className="space-y-1.5">
                  {columnasVisibles.filter((c) => !c.ocultarEnMovil).map((c, i) => (
                    <div key={c.clave} className={i === 0 ? "text-lg font-semibold" : "flex justify-between gap-3 text-base"}>
                      {i > 0 && <dt className="text-slate-500">{c.titulo}</dt>}
                      <dd className={i > 0 ? "min-w-0 text-right [&_.rounded-full]:whitespace-normal [&_.rounded-full]:rounded-xl" : ""}>
                        <VerCelda c={f.celdas[c.clave] ?? { vacio: true }} href={c.clave === colEnlace ? f.href : undefined} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          {paginas > 1 && (
            <div className="flex items-center justify-between gap-3">
              <button type="button" disabled={actual === 1} onClick={() => setPagina(actual - 1)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium disabled:opacity-40">
                ← Anterior
              </button>
              <span className="text-slate-600">Página {actual} de {paginas}</span>
              <button type="button" disabled={actual === paginas} onClick={() => setPagina(actual + 1)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium disabled:opacity-40">
                Siguiente →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
