import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createApplicantUploadUrl, updateApplication } from "@/app/form/_actions/form-actions";
import { applicationToFormData } from "@/app/form/_components/form-types";
import { ScholarshipForm } from "@/app/form/_components/scholarship-form";
import { ServerActionsProvider } from "@/components/server-actions";
import { getApplicant } from "@/lib/auth/applicant-session";
import { findEditableApplication } from "@/lib/applicant/scholarship-state";
import { logoutApplicant } from "../../../_actions/applicant-actions";
import { ApplicantBar } from "../../../_components/account-forms";
import { EditApplicationIntro } from "../../../_components/edit-application-intro";

export const metadata: Metadata = { title: "Editar solicitação — Solicitação de Bolsa" };
export const dynamic = "force-dynamic";

const MY_APPLICATION = "/solicitar-bolsa/minha-solicitacao";

export default async function EditarSolicitacaoPage() {
  const applicant = await getApplicant();
  if (!applicant) redirect("/solicitar-bolsa/entrar");

  const application = await findEditableApplication(applicant.id);
  // Só a solicitação em análise pode mudar; depois da decisão, volta ao acompanhamento.
  if (!application || application.status !== "pendente") redirect(MY_APPLICATION);

  return (
    // O formulário chama `submitApplication`; aqui ela grava na solicitação existente.
    <ServerActionsProvider
      actions={{ createUploadUrl: createApplicantUploadUrl, submitApplication: updateApplication, logoutApplicant }}
    >
      <ApplicantBar email={applicant.email} />
      <EditApplicationIntro />
      <ScholarshipForm
        mode="edit"
        initialData={applicationToFormData({ ...application, collaboration: application.collaboration ?? null })}
      />
    </ServerActionsProvider>
  );
}
