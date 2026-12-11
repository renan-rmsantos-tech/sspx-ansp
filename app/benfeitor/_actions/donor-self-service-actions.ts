"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { clearFailures, lockedFor, recordFailure } from "@/lib/auth/throttle";
import { allowAccountEmail } from "@/lib/applicant/email-rate-limit";
import { receiptSourceIp } from "@/lib/donor-receipts/throttle";
import { PRIORADO_NENHUMA, PRIORADOS_CAPELAS_GROUPS } from "@/lib/data/priorados-capelas";
import { BRAZILIAN_UFS } from "@/lib/validations/donor-schema";
import { donorSelfServiceEnabled } from "@/lib/donor-self-service/config";
import {
  sendDonorAccessLinkEmail,
  sendDonorChangeConfirmationEmail,
  sendDonorChangeNoticeEmail,
} from "@/lib/donor-self-service/emails";
import {
  arcaContactEmail,
  changeContributionTerms,
  changeDonorContact,
  donorHasPledges,
  type DonorChange,
} from "@/lib/donor-self-service/service";
import { endDonorSession, readDonorSession, startDonorSession } from "@/lib/donor-self-service/session";
import { consumeDonorAccessToken, issueDonorAccessToken } from "@/lib/donor-self-service/tokens";
import { normalizeDonorEmail } from "@/lib/donor-self-service/terms";
import { allowDonorLinkRequest } from "@/lib/donor-self-service/throttle";
import type {
  DonorAccessFormState,
  DonorContactInput,
  DonorContactResult,
  DonorContributionInput,
  DonorContributionResult,
  DonorEnterState,
} from "@/lib/donor-self-service/types";

const UNAVAILABLE = "Este serviço não está disponível no momento.";
const SESSION_ENDED = "Seu acesso terminou. Recarregue a página e peça um novo link para continuar.";
const INVALID_LINK = "Este link é inválido, já foi usado ou expirou. Peça um novo link com o seu e-mail.";
const TOO_MANY = "Muitos pedidos de link em pouco tempo. Aguarde alguns minutos e tente novamente.";
const SAVE_ERROR = "Não foi possível salvar agora. Tente novamente em alguns minutos.";

const PRIORADO_VALUES = new Set([
  PRIORADO_NENHUMA,
  ...PRIORADOS_CAPELAS_GROUPS.flatMap((group) => group.options.map((option) => option.value)),
]);

async function sourceIp(): Promise<string> {
  return receiptSourceIp(await headers());
}

/** Envia os avisos depois da resposta; uma falha de e-mail não desfaz a alteração salva. */
function notifyChanges(donor: { nome: string; email: string }, changes: DonorChange[]) {
  after(async () => {
    const contactEmail = arcaContactEmail();
    const results = await Promise.allSettled([
      sendDonorChangeConfirmationEmail(donor.email, changes, contactEmail),
      sendDonorChangeNoticeEmail(contactEmail, donor, changes),
    ]);
    if (results.some((result) => result.status === "rejected")) {
      console.error("[donor-self-service] aviso de alteração não enviado.");
    }
  });
}

export async function requestDonorAccessLink(
  _prev: DonorAccessFormState,
  formData: FormData
): Promise<DonorAccessFormState> {
  if (!donorSelfServiceEnabled()) return { error: UNAVAILABLE };
  const email = normalizeDonorEmail(formData.get("email"));
  if (!z.email().safeParse(email).success || email.length > 254) {
    return { error: "Informe um e-mail válido." };
  }
  if (!allowDonorLinkRequest(await sourceIp())) return { error: TOO_MANY };

  // A resposta é a mesma exista ou não o cadastro, e o envio sai depois dela,
  // para que nem o texto nem o tempo de resposta revelem quem é benfeitor.
  if (allowAccountEmail(email, "donor_access")) {
    after(async () => {
      try {
        if (!(await donorHasPledges(email))) return;
        const token = await issueDonorAccessToken(email);
        await sendDonorAccessLinkEmail(email, token);
      } catch {
        console.error("[donor-self-service] link de acesso não enviado.");
      }
    });
  }
  return { error: null, requestedFor: email };
}

export async function enterDonorSelfService(_prev: DonorEnterState, formData: FormData): Promise<DonorEnterState> {
  if (!donorSelfServiceEnabled()) return { error: UNAVAILABLE };
  const throttleKey = `donor-enter:${await sourceIp()}`;
  if (lockedFor(throttleKey) > 0) return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };

  const email = await consumeDonorAccessToken(String(formData.get("token") ?? ""));
  if (!email || !(await donorHasPledges(email))) {
    recordFailure(throttleKey);
    return { error: INVALID_LINK };
  }
  clearFailures(throttleKey);
  await startDonorSession(email);
  redirect("/benfeitor/minha-doacao");
}

const contributionSchema = z.object({
  pledge_id: z.uuid(),
  valor: z.number().positive("Informe um valor maior que zero.").max(1_000_000, "Informe um valor menor.")
    .refine((value) => Math.round(value * 100) === value * 100, "Use no máximo dois centavos."),
  dia_vencimento: z.number().int().min(1).max(31),
});

export async function updateDonorContribution(input: DonorContributionInput): Promise<DonorContributionResult> {
  if (!donorSelfServiceEnabled()) return { success: false, errors: { _form: UNAVAILABLE } };
  const { email } = await readDonorSession();
  if (!email) return { success: false, errors: { _form: SESSION_ENDED } };

  const parsed = contributionSchema.safeParse(input);
  if (!parsed.success) {
    const valorIssue = parsed.error.issues.find((issue) => issue.path[0] === "valor");
    return { success: false, errors: valorIssue ? { valor: valorIssue.message } : { _form: SAVE_ERROR } };
  }

  try {
    const result = await changeContributionTerms(email, parsed.data);
    if (!result.ok) {
      const message = {
        not_found: SAVE_ERROR,
        not_editable: "Esta contribuição não tem pagamentos futuros que possam ser alterados.",
        invalid_day: "Escolha um dos dias de pagamento oferecidos.",
        unchanged: "Nenhuma alteração para salvar.",
      }[result.reason];
      return { success: false, errors: { _form: message } };
    }
    notifyChanges({ nome: result.donorName, email }, result.changes);
    return { success: true, contribution: result.contribution, effectiveFrom: result.effectiveFrom };
  } catch {
    console.error("[donor-self-service] falha ao alterar contribuição.");
    return { success: false, errors: { _form: SAVE_ERROR } };
  }
}

const contactSchema = z.object({
  telefone: z.string().trim().min(1, "Informe seu telefone.").max(40, "Telefone muito longo."),
  cep: z.string().trim().refine((value) => value.replace(/\D/g, "").length === 8, "Informe um CEP com 8 números."),
  endereco: z.string().trim().min(1, "Informe seu endereço.").max(300, "Endereço muito longo."),
  residence_city: z.string().trim().min(1, "Informe sua cidade.").max(120, "Cidade muito longa."),
  residence_state: z.enum(BRAZILIAN_UFS, { message: "Selecione uma UF válida." }),
  priorado_capela: z.string().refine((value) => PRIORADO_VALUES.has(value), "Selecione o priorado ou capela."),
});

export async function updateDonorContact(input: DonorContactInput): Promise<DonorContactResult> {
  if (!donorSelfServiceEnabled()) return { success: false, errors: { _form: UNAVAILABLE } };
  const { email } = await readDonorSession();
  if (!email) return { success: false, errors: { _form: SESSION_ENDED } };

  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "_form")] ??= issue.message;
    return { success: false, errors };
  }

  try {
    const result = await changeDonorContact(email, parsed.data);
    if (!result.ok) {
      return {
        success: false,
        errors: { _form: result.reason === "unchanged" ? "Nenhuma alteração para salvar." : SAVE_ERROR },
      };
    }
    notifyChanges({ nome: result.contact.nome, email }, result.changes);
    return { success: true, contact: result.contact };
  } catch {
    console.error("[donor-self-service] falha ao alterar dados de contato.");
    return { success: false, errors: { _form: SAVE_ERROR } };
  }
}

export async function signOutDonor(): Promise<void> {
  await endDonorSession();
  redirect("/benfeitor/minha-doacao?saiu=1");
}

