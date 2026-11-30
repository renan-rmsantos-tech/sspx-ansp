"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { sendClarificationRequestEmail } from "@/lib/applicant/account-emails";
import { requireCapability, type StaffIdentity } from "@/lib/auth/authorization";
import { BYPASS_USER, isAuthBypass } from "@/lib/auth/bypass";
import { db } from "@/lib/db";
import {
  applicantAccounts,
  applications,
  clarificationRequests,
  MAX_CLARIFICATION_QUESTION,
  type ClarificationRequestStatus,
} from "@/lib/db/schema";

export interface ClarificationRequestView {
  id: string;
  pergunta: string;
  resposta: string | null;
  status: ClarificationRequestStatus;
  created_at: string;
  notified_at: string | null;
  answered_at: string | null;
  resolved_at: string | null;
}

export interface ClarificationRequestsData {
  /** E-mail da conta que enviou a solicitação; nulo nas anteriores às contas. */
  accountEmail: string | null;
  /** Última alteração da família na solicitação depois do envio. */
  updatedByFamilyAt: string | null;
  requests: ClarificationRequestView[];
}

type Result<T = undefined> = { success: true; data?: T; emailSent?: boolean } | { success: false; error: string };

const NOT_FOUND = "Solicitação não encontrada.";
const NO_ACCOUNT =
  "Esta solicitação foi enviada antes das contas de solicitante e a família ainda não criou a conta. Peça o esclarecimento por telefone ou e-mail.";

/** O usuário fictício do AUTH_BYPASS não existe em admin_users. */
function actorId(staff: StaffIdentity): string | null {
  return isAuthBypass() && staff.id === BYPASS_USER.id ? null : staff.id;
}

async function loadApplication(applicationId: string) {
  return db.query.applications.findFirst({
    columns: { id: true, status: true, applicant_account_id: true, atualizada_em: true },
    where: eq(applications.id, applicationId),
  });
}

async function accountEmail(accountId: string | null): Promise<string | null> {
  if (!accountId) return null;
  const account = await db.query.applicantAccounts.findFirst({
    columns: { email: true },
    where: eq(applicantAccounts.id, accountId),
  });
  return account?.email ?? null;
}

async function listRequests(applicationId: string): Promise<ClarificationRequestView[]> {
  return db.query.clarificationRequests.findMany({
    columns: {
      id: true,
      pergunta: true,
      resposta: true,
      status: true,
      created_at: true,
      notified_at: true,
      answered_at: true,
      resolved_at: true,
    },
    where: eq(clarificationRequests.application_id, applicationId),
    orderBy: asc(clarificationRequests.created_at),
  });
}

async function loadData(applicationId: string): Promise<ClarificationRequestsData | null> {
  const application = await loadApplication(applicationId);
  if (!application) return null;
  return {
    accountEmail: await accountEmail(application.applicant_account_id),
    updatedByFamilyAt: application.atualizada_em,
    requests: await listRequests(applicationId),
  };
}

/**
 * Envia à família um único e-mail com todos os pedidos abertos e marca o
 * aviso neles. Uma falha de envio não desfaz os pedidos: o painel mostra que
 * o aviso não saiu e permite reenviar.
 */
async function notifyOpenRequests(applicationId: string, email: string): Promise<boolean> {
  const open = (await listRequests(applicationId)).filter((request) => request.status === "aberta");
  if (open.length === 0) return false;
  try {
    await sendClarificationRequestEmail(
      email,
      open.map((request) => request.pergunta)
    );
  } catch (error) {
    console.error("[clarificationRequests] falha ao avisar a família:", error instanceof Error ? error.message : error);
    return false;
  }
  await db
    .update(clarificationRequests)
    .set({ notified_at: new Date().toISOString() })
    .where(inArray(clarificationRequests.id, open.map((request) => request.id)));
  return true;
}

export async function getClarificationRequests(applicationId: string): Promise<Result<ClarificationRequestsData>> {
  await requireCapability("applications:clarify");
  try {
    const data = await loadData(applicationId);
    if (!data) return { success: false, error: NOT_FOUND };
    return { success: true, data };
  } catch {
    return { success: false, error: "Erro ao carregar os pedidos de esclarecimento." };
  }
}

export async function createClarificationRequest(
  applicationId: string,
  input: { pergunta: string }
): Promise<Result<ClarificationRequestsData>> {
  const staff = await requireCapability("applications:clarify");
  const pergunta = (input.pergunta ?? "").trim();
  if (!pergunta) return { success: false, error: "Escreva o que a família precisa esclarecer." };
  if (pergunta.length > MAX_CLARIFICATION_QUESTION) {
    return { success: false, error: `Use no máximo ${MAX_CLARIFICATION_QUESTION} caracteres.` };
  }

  try {
    const application = await loadApplication(applicationId);
    if (!application) return { success: false, error: NOT_FOUND };
    if (application.status !== "pendente") {
      return { success: false, error: "A solicitação já foi decidida; não é possível pedir esclarecimentos." };
    }
    const email = await accountEmail(application.applicant_account_id);
    if (!email) return { success: false, error: NO_ACCOUNT };

    await db.insert(clarificationRequests).values({
      application_id: applicationId,
      pergunta,
      created_by: actorId(staff),
    });

    const emailSent = await notifyOpenRequests(applicationId, email);
    return { success: true, emailSent, data: (await loadData(applicationId)) ?? undefined };
  } catch (error) {
    console.error("[createClarificationRequest] falha:", error instanceof Error ? error.message : error);
    return { success: false, error: "Não foi possível registrar o pedido de esclarecimento." };
  }
}

export async function resendClarificationNotice(applicationId: string): Promise<Result<ClarificationRequestsData>> {
  await requireCapability("applications:clarify");
  try {
    const application = await loadApplication(applicationId);
    if (!application) return { success: false, error: NOT_FOUND };
    const email = await accountEmail(application.applicant_account_id);
    if (!email) return { success: false, error: NO_ACCOUNT };
    const emailSent = await notifyOpenRequests(applicationId, email);
    if (!emailSent) return { success: false, error: "Não foi possível enviar o aviso agora. Tente novamente em alguns minutos." };
    return { success: true, emailSent, data: (await loadData(applicationId)) ?? undefined };
  } catch {
    return { success: false, error: "Não foi possível enviar o aviso." };
  }
}

async function closeRequest(
  applicationId: string,
  requestId: string,
  from: ClarificationRequestStatus[],
  to: "resolvida" | "cancelada"
): Promise<Result<ClarificationRequestsData>> {
  const staff = await requireCapability("applications:clarify");
  try {
    const [changed] = await db
      .update(clarificationRequests)
      .set({ status: to, resolved_at: new Date().toISOString(), resolved_by: actorId(staff) })
      .where(
        and(
          eq(clarificationRequests.id, requestId),
          eq(clarificationRequests.application_id, applicationId),
          inArray(clarificationRequests.status, from)
        )
      )
      .returning({ id: clarificationRequests.id });
    if (!changed) return { success: false, error: "Este pedido já foi atualizado. Recarregue a página." };
    return { success: true, data: (await loadData(applicationId)) ?? undefined };
  } catch {
    return { success: false, error: "Não foi possível atualizar o pedido." };
  }
}

/** Dá o esclarecimento por encerrado, com ou sem resposta da família. */
export async function resolveClarificationRequest(applicationId: string, requestId: string) {
  return closeRequest(applicationId, requestId, ["respondida", "aberta"], "resolvida");
}

/** Retira um pedido feito por engano, antes de a família responder. */
export async function cancelClarificationRequest(applicationId: string, requestId: string) {
  return closeRequest(applicationId, requestId, ["aberta"], "cancelada");
}
