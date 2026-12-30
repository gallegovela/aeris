import { LANDING } from "../../content/landing";

export function About() {
  return (
    <section id="quienes-somos" className="grid items-center gap-8 px-4 py-12 desk:grid-cols-2">
      <div className="flex flex-col gap-4">
        <h2 className="font-serif text-3xl font-bold text-ink">{LANDING.aboutTitle}</h2>
        <p>
          {LANDING.aboutIntroStart}
          <strong className="text-ink">{LANDING.aboutIntroStrong}</strong>
          {LANDING.aboutIntroEnd}
        </p>
        <p>{LANDING.aboutBody}</p>
      </div>
      <div className="flex flex-col gap-1 font-semibold text-primary desk:items-center">
        {LANDING.organisation.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}
