"use client";

import { useTransition } from "react";
import { CheckCheck, LoaderCircle } from "lucide-react";
import { marcarAccesosVistos } from "@/app/(app)/actions";
import { claseBoton } from "@/components/ui";

export function BotonMarcarVistos() {
  const [pendiente, iniciar] = useTransition();
  return (
    <button disabled={pendiente} onClick={() => iniciar(() => marcarAccesosVistos())} className={claseBoton("secundario")}>
      {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
      Marcar todo como revisado
    </button>
  );
}
