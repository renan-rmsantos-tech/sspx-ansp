import type { Metadata } from "next";
import Link from "next/link";
import { registerDonorPledge } from "@/app/benfeitor/_actions/donor-actions";
import { DonorForm } from "@/app/benfeitor/_components/donor-form";
import { DonorPageLayout } from "@/app/benfeitor/_components/donor-page-layout";
import { createUploadUrl } from "@/app/form/_actions/form-actions";
import { ServerActionsProvider } from "@/components/server-actions";
import { donorSelfServiceEnabled } from "@/lib/donor-self-service/config";

export const metadata: Metadata = {
  title: "Seja um benfeitor — Arca N. S. da Providência",
  description: "Inscreva-se como benfeitor da Arca Nossa Senhora da Providência.",
};

export const dynamic = "force-dynamic";

export default function SejaUmBenfeitorPage() {
  return (
    <DonorPageLayout>
      {donorSelfServiceEnabled() && (
        <p className="mb-6 text-center text-sm text-muted">
          Já é benfeitor?{" "}
          <Link href="/benfeitor/minha-doacao" className="font-medium text-accent underline-offset-4 hover:underline">
            Consulte ou altere sua contribuição
          </Link>
          .
        </p>
      )}
      <ServerActionsProvider actions={{ createUploadUrl, registerDonorPledge }}>
        <DonorForm />
      </ServerActionsProvider>
    </DonorPageLayout>
  );
}
