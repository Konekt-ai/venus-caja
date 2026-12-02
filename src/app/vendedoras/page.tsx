import { redirect } from "next/navigation";
import GestorVendedoras from "@/components/GestorVendedoras";
import { BotonEnlace, TituloPagina } from "@/components/ui";
import { listarVendedoras } from "@/lib/consultas";
import { esDuenio, hayPinCuenta, sesionActual } from "@/lib/sesion";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const sesion = await sesionActual();
  if (!sesion) redirect("/entrar");
  if (!esDuenio(sesion)) redirect("/");

  // Solo el personal activo: quien dieron de baja en la bodega no se muestra.
  const personal = listarVendedoras(true);

  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <TituloPagina
        titulo="Vendedoras"
        descripcion="Los PIN para entrar (VENTAS y TIANGUIS) y quien aparece al cobrar en &quot;Quien hizo la venta&quot;."
        accion={<BotonEnlace href="/">Ir a cobrar</BotonEnlace>}
      />
      <GestorVendedoras
        personal={personal}
        conPin={{ ventas: hayPinCuenta("ventas"), tianguis: hayPinCuenta("tianguis") }}
      />
    </main>
  );
}
