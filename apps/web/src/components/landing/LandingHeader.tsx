import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { LANDING } from "../../content/landing";
import { Logo } from "../logo";
import { Button } from "../ui/button";

export function LandingHeader({ accessTo }: { accessTo: "/acceso" | "/inicio" }) {
  return (
    <header className="flex items-center justify-between gap-3 py-4">
      <Link to="/">
        <Logo className="w-24 desk:w-32" />
      </Link>
      <div className="flex items-center gap-3 desk:gap-8">
        <a href="#quienes-somos" className="text-sm text-text hover:underline">
          {LANDING.aboutTitle}
        </a>
        <Button asChild className="bg-ink hover:bg-ink/90">
          <Link to={accessTo}>
            <Lock aria-hidden="true" className="size-4" />
            Acceder
          </Link>
        </Button>
      </div>
    </header>
  );
}
