// Logo de AERIS, encuadrado para dejar fuera los márgenes y el lema del original.
export function Logo({ className = "w-36" }: { className?: string }) {
  return (
    <span className={`block aspect-[1.68] overflow-hidden ${className}`}>
      <img
        src="/img/aeris.png"
        alt="AERIS"
        className="-mt-[4.8%] -ml-[11.5%] block w-[123%] max-w-none brightness-[1.065] contrast-[1.12]"
      />
    </span>
  );
}
