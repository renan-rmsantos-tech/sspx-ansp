import { applicantLinkOrigin, sendApplicantEmail } from "@/lib/email/send-applicant-email";
import { PRIORADO_NENHUMA, PRIORADOS_CAPELAS_GROUPS } from "@/lib/data/priorados-capelas";
import { formatBRL, formatCompetencia } from "./format";
import type { DonorChange } from "./service";

const SIGNATURE = "Arca Nossa Senhora da Providência";

const FIELD_LABELS: Record<DonorChange["field"], string> = {
  valor: "Valor mensal",
  dia_vencimento: "Dia do pagamento",
  telefone: "Telefone",
  cep: "CEP",
  endereco: "Endereço",
  residence_city: "Cidade",
  residence_state: "Estado (UF)",
  priorado_capela: "Priorado / Capela",
};

function prioradoLabel(value: string | null): string | null {
  if (!value) return value;
  if (value === PRIORADO_NENHUMA) return "Nenhuma";
  for (const group of PRIORADOS_CAPELAS_GROUPS) {
    const option = group.options.find((item) => item.value === value);
    if (option) return option.label;
  }
  return value;
}

function display(field: DonorChange["field"], value: string | null): string {
  if (value === null || value === "") return "(não informado)";
  if (field === "valor") return formatBRL(Number(value));
  if (field === "dia_vencimento") return `dia ${value}`;
  if (field === "priorado_capela") return prioradoLabel(value) ?? value;
  return value;
}

/** Uma linha por alteração: "• Valor mensal: R$ 200,00 → R$ 300,00 (a partir de janeiro de 2027)". */
export function describeDonorChanges(changes: DonorChange[]): string {
  return changes
    .map((change) => {
      const when = change.effective_from ? ` (a partir de ${formatCompetencia(change.effective_from)})` : "";
      return `• ${FIELD_LABELS[change.field]}: ${display(change.field, change.old_value)} → ${display(change.field, change.new_value)}${when}`;
    })
    .join("\n");
}

export function sendDonorAccessLinkEmail(to: string, token: string) {
  return sendApplicantEmail({
    to,
    subject: "Seu link de acesso — Minha doação",
    body: `Prezado(a) benfeitor(a),

Recebemos um pedido para acessar os dados da sua contribuição à ${SIGNATURE}.

Use o botão abaixo para entrar. O link vale por 30 minutos e só pode ser usado uma vez.

Se você não fez este pedido, pode ignorar esta mensagem; nada foi alterado.`,
    action: {
      label: "Acessar minha doação",
      url: `${applicantLinkOrigin()}/benfeitor/minha-doacao/acesso?token=${encodeURIComponent(token)}`,
    },
  });
}

export function sendDonorChangeConfirmationEmail(to: string, changes: DonorChange[], contactEmail: string) {
  return sendApplicantEmail({
    to,
    subject: "Seus dados de benfeitor foram atualizados",
    body: `Prezado(a) benfeitor(a),

Registramos as seguintes alterações nos seus dados de benfeitor da ${SIGNATURE}:

${describeDonorChanges(changes)}

Se você não reconhece estas alterações, escreva para ${contactEmail}.

Agradecemos a sua generosidade.`,
  });
}

export function sendDonorChangeNoticeEmail(
  to: string,
  donor: { nome: string; email: string },
  changes: DonorChange[]
) {
  return sendApplicantEmail({
    to,
    subject: `Benfeitor alterou seus dados: ${donor.nome}`,
    body: `${donor.nome} (${donor.email}) alterou os próprios dados em Minha doação:

${describeDonorChanges(changes)}

As parcelas já tratadas (com lembrete enviado, comprovante ou conferência) continuam como estavam.`,
  });
}
