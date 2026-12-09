/** Fragmentos SQL compartidos por los repositorios. */

/**
 * Fecha y hora local de Saltillo. Oracle Autonomous Database usa UTC en
 * SYSDATE; esta expresion convierte la hora del servidor a America/Monterrey
 * para que "hoy" y la fecha limite de las rentas coincidan con la tienda.
 */
export const LOCAL_NOW = "CAST(SYSTIMESTAMP AT TIME ZONE 'America/Monterrey' AS DATE)";

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}
