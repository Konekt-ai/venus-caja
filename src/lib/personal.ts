import "server-only";
import { getDb } from "./db";

/**
 * Eliminar a una persona por completo: de la caja y del personal de la
 * bodega. Ya no sale en ninguna lista.
 *
 * El historial no se pierde: las ventas, el historial de la bodega y los
 * reportes guardan el nombre escrito, asi que lo que vendio sigue diciendo
 * su nombre. Se borra su renglon de caja_vendedoras y se vacia el numero de
 * persona en sus ventas. Las llaves de la base harian eso solas, pero se
 * hace a mano: una base vieja pudo haber creado esas tablas sin sus llaves,
 * y ahi el borrado dejaria numeros apuntando a nadie.
 *
 * Devuelve el nombre de quien se elimino, o null si ya no estaba.
 */
export function eliminarPersona(personalId: number): string | null {
  const db = getDb();
  return db.transaction((): string | null => {
    const persona = db.prepare("SELECT nombre FROM personal WHERE id = ?").get(personalId) as
      | { nombre: string }
      | undefined;
    if (!persona) return null;
    db.prepare("DELETE FROM caja_vendedoras WHERE personal_id = ?").run(personalId);
    db.prepare("UPDATE caja_ventas SET vendedora_id = NULL WHERE vendedora_id = ?").run(personalId);
    db.prepare("DELETE FROM personal WHERE id = ?").run(personalId);
    return persona.nombre;
  })();
}
