/** Carpetas y tipos de documento del expediente de cada persona (la base solo valida la carpeta). */
export const CARPETAS_EMPLEADO = [
  { clave: "expedientes", titulo: "Expedientes", tipos: [
    { clave: "cedula", titulo: "Cédula de identidad" }, { clave: "delincuencia", titulo: "Hoja de delincuencia" },
    { clave: "psicologico", titulo: "Examen psicológico" }, { clave: "titulos", titulo: "Títulos / Carnets" },
    { clave: "contrato", titulo: "Contrato laboral" }, { clave: "puesto", titulo: "Descripción del puesto" },
  ] },
  { clave: "vacaciones", titulo: "Vacaciones", tipos: [{ clave: "saldo", titulo: "Saldo" }, { clave: "solicitud", titulo: "Solicitud de vacaciones" }] },
  { clave: "pagos", titulo: "Pagos", tipos: [{ clave: "aguinaldos", titulo: "Aguinaldos" }, { clave: "liquidaciones", titulo: "Liquidaciones" }] },
] as const;
export type CarpetaEmpleado = (typeof CARPETAS_EMPLEADO)[number]["clave"];
export const tipoValido = (carpeta: string, tipo: string) => CARPETAS_EMPLEADO.some((c) => c.clave === carpeta && c.tipos.some((t) => t.clave === tipo));
