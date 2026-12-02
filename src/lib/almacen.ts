"use client";

import { lugarDeCaja, type Lugar } from "./lugar";
import type { LineaVenta, ModeloCaja, QuienVende, VentaParaGuardar } from "./tipos";

/**
 * Lo que la caja guarda en la propia computadora de la tienda.
 *
 * Es lo que sostiene la regla mas importante del sistema: si se cae el
 * internet, se sigue cobrando. La venta se escribe aqui primero, el ticket
 * se imprime desde aqui, y la subida al servidor va por atras. Si la subida
 * falla, la venta se queda en la cola y se reintenta sola.
 */

const LLAVE_COLA = "venus_caja_cola";
const LLAVE_CATALOGO = "venus_caja_catalogo";
const LLAVE_ESPERA = "venus_caja_espera";
const LLAVE_FOLIO = "venus_caja_folio";
const LLAVE_EN_CURSO = "venus_caja_en_curso";
const LLAVE_VENDEDORAS = "venus_caja_vendedoras";
const LLAVE_RECHAZADAS = "venus_caja_rechazadas";

function leer<T>(llave: string, siNoHay: T): T {
  try {
    const crudo = window.localStorage.getItem(llave);
    if (!crudo) return siNoHay;
    return JSON.parse(crudo) as T;
  } catch {
    return siNoHay;
  }
}

function escribir(llave: string, valor: unknown): void {
  try {
    window.localStorage.setItem(llave, JSON.stringify(valor));
  } catch {
    // Si el navegador no deja guardar (modo privado, disco lleno), la venta
    // ya se mando al servidor de todos modos: se pierde la red de seguridad,
    // no la venta.
  }
}

/**
 * Un identificador unico por venta. Es la llave que evita que una venta
 * reintentada tres veces se guarde tres veces.
 *
 * crypto.randomUUID solo existe en paginas seguras (https o localhost); si
 * entran por la direccion de red de la bodega, no esta, y hay que armarlo a
 * mano.
 */
export function idUnico(): string {
  const c = window.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const azar = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(azar);
  else for (let i = 0; i < 16; i++) azar[i] = Math.floor(Math.random() * 256);
  let salida = "";
  for (let i = 0; i < 16; i++) salida += (azar[i] ?? 0).toString(16).padStart(2, "0");
  return `${salida.slice(0, 8)}-${salida.slice(8, 12)}-${salida.slice(12, 16)}-${salida.slice(
    16,
    20
  )}-${salida.slice(20)}`;
}

// --- Catalogo -------------------------------------------------------------

/**
 * La tienda y el tianguis guardan su copia aparte: cada una trae las piezas
 * de su lugar. La de la tienda conserva la llave de siempre.
 */
function llaveCatalogo(lugar: Lugar): string {
  return lugar === "tianguis" ? `${LLAVE_CATALOGO}_tianguis` : LLAVE_CATALOGO;
}

/** Se guarda una copia para poder cobrar aunque el servidor no conteste. */
export function guardarCatalogo(catalogo: ModeloCaja[], lugar: Lugar): void {
  escribir(llaveCatalogo(lugar), catalogo);
}

export function catalogoGuardado(lugar: Lugar): ModeloCaja[] {
  return leer<ModeloCaja[]>(llaveCatalogo(lugar), []);
}

/**
 * La lista de quien vende, por la misma razon: sin ella no se podria cobrar
 * sin internet. Cada lugar guarda la suya.
 */
function llaveVendedoras(lugar: Lugar): string {
  return `${LLAVE_VENDEDORAS}_${lugar}`;
}

export function guardarVendedoras(vendedoras: QuienVende[], lugar: Lugar): void {
  escribir(llaveVendedoras(lugar), vendedoras);
}

export function vendedorasGuardadas(lugar: Lugar): QuienVende[] {
  return leer<QuienVende[]>(llaveVendedoras(lugar), []);
}

// --- Folio ----------------------------------------------------------------

/**
 * El folio se calcula aqui para que el ticket se imprima en el momento,
 * haya internet o no. El servidor lo respeta si esta libre.
 */
/**
 * Cada caja cuenta sus folios aparte (C1-000001 y T1-000001 no son el mismo
 * contador). La de la tienda conserva la llave de siempre, para no reiniciar
 * la cuenta de una computadora que ya estaba cobrando.
 */
function llaveFolio(caja: string): string {
  return lugarDeCaja(caja) === "tianguis" ? `${LLAVE_FOLIO}_${caja}` : LLAVE_FOLIO;
}

export function siguienteFolioLocal(caja: string, minimo: number): string {
  const guardado = leer<number>(llaveFolio(caja), 0);
  const siguiente = Math.max(guardado, minimo) + 1;
  escribir(llaveFolio(caja), siguiente);
  return `${caja}-${String(siguiente).padStart(6, "0")}`;
}

export function ajustarFolioLocal(caja: string, numero: number): void {
  const guardado = leer<number>(llaveFolio(caja), 0);
  if (numero > guardado) escribir(llaveFolio(caja), numero);
}

// --- Cola de ventas por subir --------------------------------------------

export type EnCola = { venta: VentaParaGuardar; intentos: number };

/**
 * Una venta que el servidor no quiso guardar, con lo que dijo. NO se tira:
 * se queda aqui, a la vista en la pantalla de cobrar, hasta que alguien la
 * reintente o diga que ya la capturo a mano. Antes se borraba sola y la
 * venta desaparecia sin que nadie se enterara.
 */
export type Rechazada = { venta: VentaParaGuardar; motivo: string; cuando: string };

export function encolar(venta: VentaParaGuardar): void {
  const cola = leer<EnCola[]>(LLAVE_COLA, []);
  cola.push({ venta, intentos: 0 });
  escribir(LLAVE_COLA, cola);
}

export function cola(): EnCola[] {
  return leer<EnCola[]>(LLAVE_COLA, []);
}

export function sacarDeCola(id: string): void {
  const cola = leer<EnCola[]>(LLAVE_COLA, []);
  escribir(
    LLAVE_COLA,
    cola.filter((c) => c.venta.id !== id)
  );
}

export function contarIntento(id: string): void {
  const actual = leer<EnCola[]>(LLAVE_COLA, []);
  for (const c of actual) if (c.venta.id === id) c.intentos += 1;
  escribir(LLAVE_COLA, actual);
}

export function rechazadas(): Rechazada[] {
  return leer<Rechazada[]>(LLAVE_RECHAZADAS, []);
}

/**
 * Pasa una venta de la cola a las rechazadas. Primero se escribe en las
 * rechazadas y despues se saca de la cola: si algo se interrumpe a la mitad,
 * la venta queda repetida en las dos listas (y el servidor no la guarda dos
 * veces, por su id), nunca en ninguna.
 */
function apartarRechazada(venta: VentaParaGuardar, motivo: string): void {
  const lista = rechazadas().filter((r) => r.venta.id !== venta.id);
  lista.push({ venta, motivo, cuando: new Date().toISOString() });
  escribir(LLAVE_RECHAZADAS, lista);
  sacarDeCola(venta.id);
}

/** Vuelve a mandar una rechazada a la cola, por si ya se arreglo lo que fallaba. */
export function reintentarRechazada(id: string): void {
  const lista = rechazadas();
  const esa = lista.find((r) => r.venta.id === id);
  if (!esa) return;
  if (!cola().some((c) => c.venta.id === id)) {
    const actual = cola();
    actual.push({ venta: esa.venta, intentos: 0 });
    escribir(LLAVE_COLA, actual);
  }
  escribir(
    LLAVE_RECHAZADAS,
    lista.filter((r) => r.venta.id !== id)
  );
}

/** Quitar una rechazada que ya se capturo de otra forma. Lo decide una persona. */
export function descartarRechazada(id: string): void {
  escribir(
    LLAVE_RECHAZADAS,
    rechazadas().filter((r) => r.venta.id !== id)
  );
}

/**
 * Pedirle al navegador que no borre lo de la caja aunque el telefono se quede
 * sin espacio. Sin esto, Android puede limpiar los datos de las paginas para
 * hacer lugar, y ahi irian las ventas sin subir. No todos los navegadores lo
 * conceden (o lo conceden sin preguntar); si no, se sigue igual.
 */
export function pedirQueNoSeBorre(): void {
  try {
    const almacen = window.navigator.storage;
    if (almacen && typeof almacen.persist === "function") void almacen.persist().catch(() => {});
  } catch {
    // Navegador viejo: no hay a quien pedirselo.
  }
}

export type ResultadoDeSubir = {
  subidas: number;
  pendientes: number;
  cambiosDeFolio: { enviado: string; quedo: string }[];
  /**
   * El servidor dijo que la sesion se cerro (vencio, o se apago el equipo y
   * se perdio). Las ventas se quedan en la cola; hay que volver a entrar con
   * el PIN para que se suban.
   */
  sesionCerrada: boolean;
  /** Cuantas se apartaron como rechazadas en esta vuelta. */
  rechazadasNuevas: number;
};

/**
 * Intenta subir lo que este pendiente. Se llama al abrir la pantalla, al
 * cobrar, al volver la conexion y cada minuto.
 *
 * Una venta solo sale de la cola cuando el servidor contesta que la guardo.
 * Cualquier otra cosa la deja donde esta, o la aparta como rechazada si el
 * servidor la reviso y dijo que no. Nunca se borra sola.
 */
export async function vaciarCola(): Promise<ResultadoDeSubir> {
  let subidas = 0;
  let rechazadasNuevas = 0;
  let sesionCerrada = false;
  const cambiosDeFolio: { enviado: string; quedo: string }[] = [];

  for (const pendiente of cola()) {
    let respuesta: Response;
    try {
      respuesta = await fetch("/api/venta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pendiente.venta),
      });
    } catch {
      // Sin conexion: se queda para la proxima.
      contarIntento(pendiente.venta.id);
      continue;
    }

    // La sesion se cerro. No es culpa de la venta: con el PIN de nuevo se
    // sube igual. Y si a esta le paso, a las demas tambien, asi que ni se
    // intentan.
    if (respuesta.status === 401) {
      sesionCerrada = true;
      break;
    }

    type Cuerpo = { ok?: boolean; error?: string; datos?: { folio?: string } };
    let cuerpo: Cuerpo | null = null;
    try {
      cuerpo = (await respuesta.json()) as Cuerpo | null;
    } catch {
      cuerpo = null;
    }

    if (respuesta.ok && cuerpo?.ok === true) {
      // El servidor respeta el folio que se imprimio, salvo que ya
      // estuviera ocupado. Si le toco otro hay que decirlo: la clienta se
      // fue con un papel que ya no coincide con el registro.
      const quedo = cuerpo.datos?.folio;
      const enviado = pendiente.venta.folio;
      if (quedo && enviado && quedo !== enviado) cambiosDeFolio.push({ enviado, quedo });
      sacarDeCola(pendiente.venta.id);
      subidas++;
      continue;
    }

    // El servidor la reviso y dijo que no (400): reintentarla igual no va a
    // servir y atoraria a las demas. Se aparta con su motivo, a la vista.
    if (respuesta.status === 400 && cuerpo && cuerpo.ok === false) {
      apartarRechazada(pendiente.venta, cuerpo.error || "El servidor no la quiso guardar.");
      rechazadasNuevas++;
      continue;
    }

    // Cualquier otra cosa (el servidor apagado, el tunel caido, una pagina
    // del WiFi en lugar de la respuesta): no se sabe si se guardo, asi que se
    // queda en la cola. Si si se habia guardado, el id evita que se repita.
    contarIntento(pendiente.venta.id);
  }
  return { subidas, pendientes: cola().length, cambiosDeFolio, sesionCerrada, rechazadasNuevas };
}

// --- La venta que se esta cobrando ----------------------------------------

/**
 * Lo que lleva el mostrador en este momento se guarda en cada cambio.
 *
 * Sirve para dos cosas que pasan seguido: que una vendedora entregue el turno
 * a media venta y la otra entre con su PIN sin que se pierda nada, y que si
 * alguien recarga sin querer o se va la luz un segundo, la venta siga ahi.
 */
export type VentaEnCurso = {
  lineas: LineaVenta[];
  descuento_tipo: string;
  descuento_valor: number;
};

export function guardarVentaEnCurso(venta: VentaEnCurso): void {
  if (!venta.lineas.length) {
    window.localStorage.removeItem(LLAVE_EN_CURSO);
    return;
  }
  escribir(LLAVE_EN_CURSO, venta);
}

export function ventaEnCurso(): VentaEnCurso | null {
  return leer<VentaEnCurso | null>(LLAVE_EN_CURSO, null);
}

// --- Ventas en espera -----------------------------------------------------

export type VentaEnEspera = {
  id: string;
  etiqueta: string;
  lineas: LineaVenta[];
  guardada: string;
};

export function ventasEnEspera(): VentaEnEspera[] {
  return leer<VentaEnEspera[]>(LLAVE_ESPERA, []);
}

export function dejarEnEspera(lineas: LineaVenta[]): VentaEnEspera[] {
  const lista = ventasEnEspera();
  const primera = lineas[0];
  const otras = lineas.length - 1;

  lista.push({
    id: idUnico(),
    // La etiqueta se arma sola con la primera prenda: alcanza para que la
    // vendedora reconozca de quien era sin tener que escribir nada.
    etiqueta: !primera
      ? "Venta vacia"
      : otras === 0
        ? primera.codigo
        : `${primera.codigo} y ${otras} ${otras === 1 ? "prenda mas" : "prendas mas"}`,
    lineas,
    guardada: new Date().toISOString(),
  });
  escribir(LLAVE_ESPERA, lista);
  return lista;
}

export function retomarDeEspera(id: string): { lineas: LineaVenta[]; resto: VentaEnEspera[] } {
  const lista = ventasEnEspera();
  const encontrada = lista.find((v) => v.id === id);
  const resto = lista.filter((v) => v.id !== id);
  escribir(LLAVE_ESPERA, resto);
  return { lineas: encontrada?.lineas ?? [], resto };
}
