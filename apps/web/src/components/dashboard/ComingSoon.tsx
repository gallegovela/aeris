// Lo que depende de módulos sin construir: sin cifras ni ejemplos (RF-DSH-08).
import { Block, card } from "./Stat";

export function ComingSoon({ blocks }: { blocks: string[] }) {
  return (
    <Block title="Próximamente">
      <ul className="grid gap-2 sm:grid-cols-2">
        {blocks.map((title) => (
          <li key={title} className={card}>
            <h3 className="font-medium text-ink">{title}</h3>
            <p className="text-sm text-muted">Próximamente</p>
          </li>
        ))}
      </ul>
    </Block>
  );
}
