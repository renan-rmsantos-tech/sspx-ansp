import { definePrototype, type PrototypeProps } from "@protohq/cli";
import { ServerActionsProvider } from "@/components/server-actions";
import { fixtureActions } from "@/proto/server-actions.fixtures";
import { DonorPageLayout } from "@/app/benfeitor/_components/donor-page-layout";
import { DonorAccessEnterForm, DonorAccessRequestForm } from "./access-forms";
import { DonorSelfServicePanel, contributionSavedMessage } from "./donor-panel";
import {
  accessRateLimited,
  accessSent,
  contactErrors,
  contributionErrors,
  donorEmail,
  enterInvalid,
  monthly,
  panelData,
  panelManyData,
  panelMissingPhoneData,
  savedContribution,
} from "./minha-doacao.fixtures";

export const meta = definePrototype({
  title: "Minha doação (autoatendimento do benfeitor)",
  spec: "publico",
  route: "/benfeitor/minha-doacao",
  standalone: true,
  states: [
    { id: "pedir-link", label: "Pedir link de acesso" },
    { id: "pedir-link-enviado", label: "Pedir link: mensagem enviada" },
    { id: "pedir-link-muitas-tentativas", label: "Pedir link: muitas tentativas" },
    { id: "pedir-link-acesso-encerrado", label: "Pedir link: acesso encerrado" },
    { id: "acessar", label: "Abrir o link do e-mail" },
    { id: "acessar-link-invalido", label: "Abrir o link: inválido ou expirado" },
    { id: "painel", label: "Painel" },
    { id: "painel-varios-cadastros", label: "Painel: vários cadastros com o mesmo e-mail" },
    { id: "alterar-contribuicao", label: "Alterar valor ou dia" },
    { id: "alterar-contribuicao-erro", label: "Alterar valor ou dia: falha ao salvar" },
    { id: "contribuicao-salva", label: "Alterar valor ou dia: salvo" },
    { id: "alterar-contato", label: "Alterar dados de contato" },
    { id: "alterar-contato-erros", label: "Alterar dados de contato: telefone ausente" },
    { id: "contato-salvo", label: "Alterar dados de contato: salvo" },
  ],
});

/** Na galeria, salvar devolve sucesso com os dados enviados. */
const actions = fixtureActions({
  updateDonorContribution: async (input) => ({
    success: true,
    contribution: { ...monthly, ...panelManyData.contributions.find((c) => c.id === input.pledge_id), valor: input.valor, dia_vencimento: input.dia_vencimento },
    effectiveFrom: "2027-01",
  }),
  updateDonorContact: async (input) => ({ success: true, contact: { ...panelData.contact, ...input } }),
});

function Screen({ state }: { state: string }) {
  switch (state) {
    case "pedir-link-enviado":
      return <DonorAccessRequestForm initialState={accessSent} />;
    case "pedir-link-muitas-tentativas":
      return <DonorAccessRequestForm initialState={accessRateLimited} />;
    case "pedir-link-acesso-encerrado":
      return <DonorAccessRequestForm notice="session_ended" />;
    case "acessar":
      return <DonorAccessEnterForm token="token-de-exemplo" />;
    case "acessar-link-invalido":
      return <DonorAccessEnterForm token="token-de-exemplo" initialState={enterInvalid} />;
    case "painel":
      return <DonorSelfServicePanel data={panelData} />;
    case "painel-varios-cadastros":
      return <DonorSelfServicePanel data={panelManyData} />;
    case "alterar-contribuicao":
      return <DonorSelfServicePanel data={panelData} initialEditing={{ kind: "contribution", id: monthly.id }} />;
    case "alterar-contribuicao-erro":
      return (
        <DonorSelfServicePanel
          data={panelData}
          initialEditing={{ kind: "contribution", id: monthly.id }}
          initialErrors={contributionErrors}
        />
      );
    case "contribuicao-salva":
      return (
        <DonorSelfServicePanel
          data={{ ...panelData, contributions: [savedContribution] }}
          initialSaved={{
            kind: "contribution",
            id: savedContribution.id,
            message: contributionSavedMessage(savedContribution, "2027-01", donorEmail),
          }}
        />
      );
    case "alterar-contato":
      return <DonorSelfServicePanel data={panelData} initialEditing={{ kind: "contact" }} />;
    case "alterar-contato-erros":
      return <DonorSelfServicePanel data={panelMissingPhoneData} initialEditing={{ kind: "contact" }} initialErrors={contactErrors} />;
    case "contato-salvo":
      return (
        <DonorSelfServicePanel
          data={panelData}
          initialSaved={{ kind: "contact", message: `Dados atualizados. Enviamos uma confirmação para ${donorEmail}.` }}
        />
      );
    default:
      return <DonorAccessRequestForm />;
  }
}

export default function Prototype({ state }: PrototypeProps) {
  return (
    <ServerActionsProvider actions={actions}>
      <DonorPageLayout title="Minha doação" description={null}>
        <Screen key={state} state={state} />
      </DonorPageLayout>
    </ServerActionsProvider>
  );
}
