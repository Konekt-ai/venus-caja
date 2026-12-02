"use client";

import { useState, useTransition } from "react";
import {
  agregarVendedora,
  cambiarVendeEn,
  eliminarVendedora,
  ponerPinCuenta,
  quitarPinDeCuenta,
} from "@/acciones/vendedoras";
import type { Vendedora } from "@/lib/consultas";
import { OPCIONES_VENDE_EN, type VendeEn } from "@/lib/lugar";
import { Aviso, Boton, Insignia, Tarjeta } from "./ui";
import { IconoCandado, IconoPersona } from "./iconos";

type Cuenta = "ventas" | "tianguis";

/**
 * Las cuentas compartidas, como las define CUENTAS en lib/sesion (que es
 * del servidor y no se puede importar aqui).
 */
const CUENTAS_COMPARTIDAS: { cuenta: Cuenta; nombre: string; explicacion: string }[] = [
  {
    cuenta: "ventas",
    nombre: "VENTAS",
    explicacion: "Para la tienda: con este PIN entran todas a cobrar y se descuenta de lo que hay en la tienda.",
  },
  {
    cuenta: "tianguis",
    nombre: "TIANGUIS",
    explicacion:
      "Para el tianguis (el SUNMI): con este PIN la caja cobra y descuenta de lo que hay en el tianguis. Sus tickets empiezan con T.",
  },
];

/**
 * Los PIN para entrar y quien aparece al cobrar.
 *
 * Se entra solo con las cuentas VENTAS y TIANGUIS; las vendedoras no tienen
 * PIN propio. Aqui se decide quien sale en la lista de "quien hizo la
 * venta" y en que lugar. La lista sale del personal que ya capturaron en la
 * bodega (es la misma gente, no hay por que escribirla dos veces), asi que
 * tambien sale la gente de bodega: a esa se le pone "No aparece".
 */
export default function GestorVendedoras({
  personal,
  conPin,
}: {
  personal: Vendedora[];
  /** Que cuentas compartidas ya tienen PIN. */
  conPin: Record<Cuenta, boolean>;
}) {
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [nombreNueva, setNombreNueva] = useState("");
  const [vendeEnNueva, setVendeEnNueva] = useState<VendeEn>("tienda");
  const [pinCuenta, setPinCuenta] = useState("");
  const [editandoCuenta, setEditandoCuenta] = useState<Cuenta | null>(null);
  // A quien se le pregunto "seguro que la eliminas?". Eliminar no tiene
  // vuelta atras, asi que se pide un segundo toque.
  const [eliminando, setEliminando] = useState<number | null>(null);
  const [pendiente, empezar] = useTransition();

  const avisar = (resultado: { ok: true; mensaje?: string } | { ok: false; error: string }) =>
    setAviso(
      resultado.ok ? { tipo: "ok", texto: resultado.mensaje ?? "Listo." } : { tipo: "error", texto: resultado.error }
    );

  const guardarCuenta = (cuenta: Cuenta) => {
    empezar(async () => {
      const resultado = await ponerPinCuenta(cuenta, pinCuenta);
      avisar(resultado);
      if (resultado.ok) {
        setPinCuenta("");
        setEditandoCuenta(null);
      }
    });
  };

  const darDeAlta = () => {
    empezar(async () => {
      const resultado = await agregarVendedora(nombreNueva, "Vendedora", vendeEnNueva);
      avisar(resultado);
      if (resultado.ok) setNombreNueva("");
    });
  };

  const aparecen = personal.filter((p) => p.vende_en !== "ninguno").length;

  return (
    <div className="space-y-4">
      {aviso ? <Aviso tipo={aviso.tipo === "ok" ? "ok" : "error"}>{aviso.texto}</Aviso> : null}

      {CUENTAS_COMPARTIDAS.map(({ cuenta, nombre, explicacion }) => (
        <Tarjeta key={cuenta}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="etiqueta mb-1">PIN de la caja: {nombre}</p>
              <p className="max-w-xl text-sm text-humo">
                {explicacion} Al cobrar se elige quien hizo la venta. {nombre} no es una vendedora: no aparece en
                la lista ni en la bodega.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {conPin[cuenta] ? (
                <Insignia tono="ok">
                  <IconoCandado tamano={13} /> Con PIN
                </Insignia>
              ) : (
                <Insignia tono="aviso">Sin PIN</Insignia>
              )}
              <Boton
                onClick={() => {
                  setEditandoCuenta((abierta) => (abierta === cuenta ? null : cuenta));
                  setPinCuenta("");
                }}
              >
                {conPin[cuenta] ? "Cambiar PIN" : "Poner PIN"}
              </Boton>
              {conPin[cuenta] ? (
                <Boton
                  variante="peligro"
                  onClick={() => empezar(async () => avisar(await quitarPinDeCuenta(cuenta)))}
                  disabled={pendiente}
                >
                  Quitar
                </Boton>
              ) : null}
            </div>
          </div>

          {editandoCuenta === cuenta ? (
            <div className="mt-3 flex flex-wrap items-end gap-3 rounded-sm border border-linea bg-crema p-3">
              <div>
                <label className="etiqueta" htmlFor={`pin-${cuenta}`}>
                  PIN nuevo
                </label>
                <input
                  id={`pin-${cuenta}`}
                  className="campo sin-flechas w-40 text-lg"
                  inputMode="numeric"
                  value={pinCuenta}
                  maxLength={8}
                  onChange={(e) => setPinCuenta(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") guardarCuenta(cuenta);
                  }}
                  placeholder="4 numeros"
                  autoComplete="off"
                />
              </div>
              <Boton variante="primario" onClick={() => guardarCuenta(cuenta)} disabled={pendiente}>
                Guardar
              </Boton>
            </div>
          ) : null}
        </Tarjeta>
      ))}

      <Tarjeta>
        <p className="etiqueta">Agregar una vendedora</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <input
              className="campo"
              value={nombreNueva}
              onChange={(e) => setNombreNueva(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") darDeAlta();
              }}
              placeholder="Nombre de la vendedora"
              autoComplete="off"
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="vende-en-nueva">
              Aparece en
            </label>
            <select
              id="vende-en-nueva"
              className="campo !w-36"
              value={vendeEnNueva}
              onChange={(e) => setVendeEnNueva(e.target.value as VendeEn)}
            >
              {OPCIONES_VENDE_EN.filter((o) => o.valor !== "ninguno").map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </div>
          <Boton variante="primario" onClick={darDeAlta} disabled={pendiente || nombreNueva.trim().length < 2}>
            Agregar
          </Boton>
        </div>
        <p className="mt-2 text-xs text-humo">
          Queda en la misma lista de personal del sistema de bodega, no en una aparte.
        </p>
      </Tarjeta>

      <Tarjeta>
        <p className="etiqueta mb-1">Quien aparece al cobrar</p>
        <p className="text-sm text-humo">
          Son las que salen en &quot;Quien hizo la venta&quot;: con VENTAS, las de la tienda; con TIANGUIS, las del
          tianguis. A quien no vende (la gente de bodega) ponle &quot;No aparece&quot;. Se guarda en cuanto lo
          cambias. Hoy aparecen {aparecen} de {personal.length}.
        </p>
      </Tarjeta>

      {personal.length === 0 ? (
        <Tarjeta>
          <p className="text-sm text-humo">
            Todavia no hay personal dado de alta. Agregalas arriba, o en el sistema de bodega en Personal, y aqui
            aparecen solas.
          </p>
        </Tarjeta>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-sm border border-linea bg-papel">
          {personal.map((persona) => (
            <li key={persona.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-crema text-humo">
                    <IconoPersona tamano={18} />
                  </span>
                  <div className="min-w-0">
                    <p className={`font-semibold ${persona.vende_en === "ninguno" ? "text-humo" : "text-tinta"}`}>
                      {persona.nombre}
                    </p>
                    <p className="text-xs text-humo">{persona.puesto || "Sin puesto"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`vende-en-${persona.id}`}>
                    Donde aparece {persona.nombre}
                  </label>
                  <select
                    id={`vende-en-${persona.id}`}
                    className="campo !w-40 !py-2 text-sm"
                    value={persona.vende_en}
                    disabled={pendiente}
                    onChange={(e) => {
                      const valor = e.target.value;
                      empezar(async () => avisar(await cambiarVendeEn(persona.id, valor)));
                    }}
                  >
                    {OPCIONES_VENDE_EN.map((o) => (
                      <option key={o.valor} value={o.valor}>
                        {o.nombre}
                      </option>
                    ))}
                  </select>
                  <Boton
                    variante="peligro"
                    onClick={() => setEliminando(eliminando === persona.id ? null : persona.id)}
                    disabled={pendiente}
                  >
                    Eliminar
                  </Boton>
                </div>
              </div>

              {eliminando === persona.id ? (
                <div className="mt-3 rounded-sm border border-rojo bg-rojo-palido p-3">
                  <p className="text-sm text-tinta">
                    <strong>Eliminar a {persona.nombre}.</strong> Ya no va a salir en ningun lado, ni aqui ni en el
                    personal de la bodega, y no se puede deshacer. Sus ventas pasadas conservan su nombre.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Boton onClick={() => setEliminando(null)}>Mejor no</Boton>
                    <Boton
                      variante="peligro"
                      disabled={pendiente}
                      onClick={() =>
                        empezar(async () => {
                          avisar(await eliminarVendedora(persona.id));
                          setEliminando(null);
                        })
                      }
                    >
                      Si, eliminar
                    </Boton>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
