import type { Metadata } from "next";
import { donorSelfServiceEnabled } from "@/lib/donor-self-service/config";
import { LandingPage } from "./_landing/landing";

export const metadata: Metadata = {
  title: "Arca Nossa Senhora da Providência — Bolsa de estudos",
  description:
    "A Arca Nossa Senhora da Providência mantém o Colégio São José e oferece bolsas de estudo a famílias que desejam uma formação católica para seus filhos.",
};

// A variável de ambiente é lida em cada requisição, não congelada no build.
export const dynamic = "force-dynamic";

export default function HomePage() {
  return <LandingPage donorSelfService={donorSelfServiceEnabled()} />;
}
