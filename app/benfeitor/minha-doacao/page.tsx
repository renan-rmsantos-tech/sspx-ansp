import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  requestDonorAccessLink,
  signOutDonor,
  updateDonorContact,
  updateDonorContribution,
} from "@/app/benfeitor/_actions/donor-self-service-actions";
import { DonorPageLayout } from "@/app/benfeitor/_components/donor-page-layout";
import { ServerActionsProvider } from "@/components/server-actions";
import { donorSelfServiceEnabled } from "@/lib/donor-self-service/config";
import { loadDonorSelfService } from "@/lib/donor-self-service/service";
import { readDonorSession } from "@/lib/donor-self-service/session";
import { DonorAccessRequestForm } from "./_components/access-forms";
import { DonorSelfServicePanel } from "./_components/donor-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Minha doação — Arca N. S. da Providência",
  robots: { index: false, follow: false },
};

export default async function MinhaDoacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ saiu?: string | string[] }>;
}) {
  if (!donorSelfServiceEnabled()) notFound();
  const query = await searchParams;
  const session = await readDonorSession();
  const data = session.email ? await loadDonorSelfService(session.email) : null;

  return (
    <DonorPageLayout title="Minha doação" description={null}>
      {data ? (
        <ServerActionsProvider actions={{ signOutDonor, updateDonorContact, updateDonorContribution }}>
          <DonorSelfServicePanel data={data} />
        </ServerActionsProvider>
      ) : (
        <ServerActionsProvider actions={{ requestDonorAccessLink }}>
          <DonorAccessRequestForm
            notice={session.expired ? "session_ended" : query.saiu === "1" ? "signed_out" : undefined}
          />
        </ServerActionsProvider>
      )}
    </DonorPageLayout>
  );
}
