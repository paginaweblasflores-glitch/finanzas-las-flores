import { marcaDe } from "@/lib/marcas";

/** Cuadrito con el color del banco o medio de pago, delante de su nombre. Si no es una marca conocida, no pinta nada. */
export function PuntoMarca({ nombre }: { nombre: string }) {
  const marca = marcaDe(nombre);
  return marca && <span aria-hidden className="mr-1.5 inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: marca.color }} />;
}
