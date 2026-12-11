import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { enterDonorSelfService } from "@/app/benfeitor/_actions/donor-self-service-actions";
import { DonorPageLayout } from "@/app/benfeitor/_components/donor-page-layout";
import { ServerActionsProvider } from "@/components/server-actions";
import { donorSelfServiceEnabled } from "@/lib/donor-self-service/config";
import { DonorAccessEnterForm } from "../_components/access-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Acessar minha doação — Arca N. S. da Providência",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** O token só é consumido no clique em "Entrar", nunca ao abrir a página. */
export default async function DonorAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  if (!donorSelfServiceEnabled()) notFound();
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : "";

  return (
    <DonorPageLayout title="Minha doação" description={null}>
      <ServerActionsProvider actions={{ enterDonorSelfService }}>
        <DonorAccessEnterForm
          token={token}
          initialState={token ? undefined : { error: "Este link está incompleto. Peça um novo link com o seu e-mail." }}
        />
      </ServerActionsProvider>
    </DonorPageLayout>
  );
}
