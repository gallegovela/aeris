// «Logros por validar», común al administrador y al tutor (RF-LOG-15).
import { Link } from "@tanstack/react-router";
import { Block, card, Stat } from "./Stat";

export function ReviewBlock({ value }: { value: number }) {
  return (
    <Block title="Logros por validar">
      <div className={`${card} flex flex-col gap-2`}>
        <dl>
          <Stat label="Pendientes" value={value} />
        </dl>
        <Link
          to="/logros/validacion"
          className="self-start text-sm font-medium text-primary underline"
        >
          Ir a validación
        </Link>
      </div>
    </Block>
  );
}
