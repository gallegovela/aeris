import { Link } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import { LANDING } from "../../content/landing";
import { Button } from "../ui/button";
import { HeroArt } from "./HeroArt";
import type { LandingCta } from "./landing-cta";

/** `cta` es `undefined` mientras no se sabe si hay sesión. */
export function Hero({ cta }: { cta: LandingCta | undefined }) {
  return (
    <section className="grid overflow-hidden rounded-3xl bg-success-soft desk:grid-cols-[13fr_15fr]">
      <div className="flex min-w-0 flex-col items-start gap-5 p-6 desk:p-14">
        <p className="flex items-center gap-3 text-xs font-bold tracking-widest text-primary uppercase">
          <span aria-hidden="true" className="h-0.5 w-8 bg-accent" />
          {LANDING.eyebrow}
        </p>
        <h1 className="font-serif text-4xl font-bold text-ink desk:text-6xl">
          {LANDING.title} <em className="font-normal text-primary">{LANDING.titleAccent}</em>
        </h1>
        <p className="text-lg">{LANDING.subtitle}</p>
        {cta?.button && (
          <Button asChild className="h-12 px-8 text-base">
            <Link to={cta.button.to}>
              <GraduationCap aria-hidden="true" className="size-5" />
              {cta.button.label}
            </Link>
          </Button>
        )}
        {cta?.status && <p className="text-sm text-muted">{cta.status}</p>}
      </div>
      <HeroArt />
    </section>
  );
}
