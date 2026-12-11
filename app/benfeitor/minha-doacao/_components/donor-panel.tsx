"use client";

import { useState } from "react";
import { useServerAction } from "@/components/server-actions";
import { PRIORADO_NENHUMA, PRIORADOS_CAPELAS_GROUPS } from "@/lib/data/priorados-capelas";
import { formatBRL, formatCompetencia, formatLongDate } from "@/lib/donor-self-service/format";
import type { DonorContact, DonorContribution, DonorSelfServiceData } from "@/lib/donor-self-service/types";
import { ContactForm } from "./contact-form";
import { ContributionForm } from "./contribution-form";
import { Notice, PanelSection, SecondaryButton, SummaryList } from "./panel-ui";

/** O que está aberto para edição ao carregar o painel (protótipos e retorno de erro). */
export type DonorPanelEditing = { kind: "contribution"; id: string } | { kind: "contact" } | null;

export type DonorPanelSaved = { kind: "contribution"; id: string; message: string } | { kind: "contact"; message: string };

function prioradoLabel(value: string): string {
  if (value === PRIORADO_NENHUMA) return "Nenhuma";
  for (const group of PRIORADOS_CAPELAS_GROUPS) {
    const option = group.options.find((item) => item.value === value);
    if (option) return option.label;
  }
  return value || "Não informado";
}

function durationLabel(contribution: DonorContribution): string {
  if (contribution.duracao === "indeterminado") return "Sem prazo definido";
  if (contribution.last_competencia) return `1 ano, até ${formatCompetencia(contribution.last_competencia)}`;
  return "1 ano";
}

export function contributionSavedMessage(contribution: DonorContribution, effectiveFrom: string, email: string): string {
  return `Alterações salvas. A partir de ${formatCompetencia(effectiveFrom)}, sua contribuição será de ${formatBRL(
    contribution.valor
  )}, com pagamento no dia ${contribution.dia_vencimento}. Enviamos uma confirmação para ${email}.`;
}

function ContributionSummary({ contribution }: { contribution: DonorContribution }) {
  if (contribution.frequencia === "unica") {
    return (
      <SummaryList
        items={[
          { label: "Valor", value: formatBRL(contribution.valor) },
          {
            label: "Data do pagamento",
            value: contribution.data_pagamento ? formatLongDate(contribution.data_pagamento) : "Não informada",
          },
        ]}
      />
    );
  }

  const items = [
    { label: "Valor mensal", value: formatBRL(contribution.valor) },
    { label: "Dia do pagamento", value: `Dia ${contribution.dia_vencimento}` },
    { label: "Duração", value: durationLabel(contribution) },
  ];
  if (contribution.next_due) {
    items.push({
      label: "Próximo pagamento",
      value: `${formatLongDate(contribution.next_due.due_date)}, ${formatBRL(contribution.next_due.expected_value)}`,
    });
  }
  return <SummaryList items={items} />;
}

function ContactSummary({ contact }: { contact: DonorContact }) {
  return (
    <SummaryList
      items={[
        { label: "Nome", value: contact.nome },
        { label: "CPF", value: contact.cpf_masked },
        { label: "E-mail", value: <span className="break-all">{contact.email}</span> },
        { label: "Telefone", value: contact.telefone || "Não informado" },
        { label: "Endereço", value: [contact.endereco, contact.cep].filter(Boolean).join(", CEP ") || "Não informado" },
        { label: "Cidade", value: [contact.residence_city, contact.residence_state].filter(Boolean).join(" – ") || "Não informada" },
        { label: "Priorado / Capela", value: prioradoLabel(contact.priorado_capela) },
      ]}
    />
  );
}

/** Painel do benfeitor: contribuições e dados de contato, com edição de uma seção por vez. */
export function DonorSelfServicePanel({
  data,
  initialEditing = null,
  initialErrors,
  initialSaved = null,
}: {
  data: DonorSelfServiceData;
  initialEditing?: DonorPanelEditing;
  initialErrors?: Record<string, string>;
  initialSaved?: DonorPanelSaved | null;
}) {
  const signOutDonor = useServerAction("signOutDonor");
  const [contributions, setContributions] = useState(data.contributions);
  const [contact, setContact] = useState(data.contact);
  const [editing, setEditing] = useState<DonorPanelEditing>(initialEditing);
  const [saved, setSaved] = useState<DonorPanelSaved | null>(initialSaved);

  function startEditing(next: NonNullable<DonorPanelEditing>) {
    setSaved(null);
    setEditing(next);
  }

  return (
    <div className="space-y-6" data-testid="donor-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-5 py-3.5">
        <p className="text-[15px] text-fg">
          Olá, {data.firstName}. <span className="text-muted">Você entrou com</span>{" "}
          <strong className="break-all font-medium">{contact.email}</strong>.
        </p>
        <form action={signOutDonor}>
          <button type="submit" className="text-sm font-medium text-accent underline-offset-4 hover:underline">
            Sair
          </button>
        </form>
      </div>

      {contributions.map((contribution) => {
        const isEditing = editing?.kind === "contribution" && editing.id === contribution.id;
        const canEdit = contribution.frequencia === "mensal" && !contribution.ended && contribution.changes_from !== null;
        const savedHere = saved?.kind === "contribution" && saved.id === contribution.id ? saved : null;
        return (
          <PanelSection
            key={contribution.id}
            testId="donor-contribution"
            title={contribution.frequencia === "mensal" ? "Contribuição mensal" : "Contribuição única"}
            subtitle={`Cadastrada em ${formatLongDate(contribution.created_at)}${contribution.ended ? " · Encerrada" : ""}`}
            action={
              canEdit && !isEditing ? (
                <SecondaryButton onClick={() => startEditing({ kind: "contribution", id: contribution.id })}>
                  Alterar valor ou dia
                </SecondaryButton>
              ) : null
            }
          >
            {savedHere && (
              <div className="mb-5">
                <Notice tone="success">{savedHere.message}</Notice>
              </div>
            )}
            {isEditing ? (
              <ContributionForm
                contribution={contribution}
                initialErrors={initialEditing === editing ? initialErrors : undefined}
                onCancel={() => setEditing(null)}
                onSaved={(result) => {
                  setContributions((all) => all.map((item) => (item.id === contribution.id ? result.contribution : item)));
                  setSaved({
                    kind: "contribution",
                    id: contribution.id,
                    message: contributionSavedMessage(result.contribution, result.effectiveFrom, contact.email),
                  });
                  setEditing(null);
                }}
              />
            ) : (
              <ContributionSummary contribution={contribution} />
            )}
            {contribution.ended && contribution.last_competencia && (
              <p className="mt-5 text-sm text-muted">
                Os pagamentos deste compromisso de um ano terminaram em {formatCompetencia(contribution.last_competencia)}.
                Obrigado pela sua generosidade.
              </p>
            )}
          </PanelSection>
        );
      })}

      <PanelSection
        testId="donor-contact"
        title="Seus dados de contato"
        action={
          editing?.kind !== "contact" ? (
            <SecondaryButton onClick={() => startEditing({ kind: "contact" })}>Alterar dados de contato</SecondaryButton>
          ) : null
        }
      >
        {saved?.kind === "contact" && (
          <div className="mb-5">
            <Notice tone="success">{saved.message}</Notice>
          </div>
        )}
        {editing?.kind === "contact" ? (
          <ContactForm
            contact={contact}
            initialErrors={initialEditing === editing ? initialErrors : undefined}
            onCancel={() => setEditing(null)}
            onSaved={(result) => {
              setContact(result.contact);
              setSaved({
                kind: "contact",
                message: `Dados atualizados. Enviamos uma confirmação para ${result.contact.email}.`,
              });
              setEditing(null);
            }}
          />
        ) : (
          <ContactSummary contact={contact} />
        )}
      </PanelSection>

      <p className="px-1 text-sm leading-relaxed text-muted">
        Para alterar nome, CPF ou e-mail, ou para encerrar uma contribuição, escreva para{" "}
        <a href={`mailto:${data.contactEmail}`} className="font-medium text-accent underline-offset-4 hover:underline">
          {data.contactEmail}
        </a>
        .
      </p>
    </div>
  );
}
