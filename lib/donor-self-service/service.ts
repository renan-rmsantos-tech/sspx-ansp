import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db as defaultDb } from "@/lib/db";
import {
  donorMonthlyInstructionSends,
  donorPaymentLedger,
  donorPledgeChanges,
  donorPledges,
  donorReminderSends,
} from "@/lib/db/schema";
import { nextOccurrence, saoPauloDate } from "@/lib/donor-recurrence";
import { PUBLIC_MONTHLY_DUE_DAYS } from "@/lib/validations/donor-schema";
import type {
  DonorContact,
  DonorContactInput,
  DonorContribution,
  DonorSelfServiceData,
} from "./types";
import {
  changesFromCompetence,
  lastCompetence,
  maskCpf,
  planTermsChange,
  type LedgerRow,
  type TermsPledge,
} from "./terms";

type Database = typeof defaultDb;
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Pledge = typeof donorPledges.$inferSelect;

/** Uma alteração registrada, para o histórico e os e-mails de confirmação. */
export type DonorChange = {
  field: "valor" | "dia_vencimento" | keyof DonorContactInput;
  old_value: string | null;
  new_value: string | null;
  effective_from: string | null;
};

const byEmail = (email: string) => sql`lower(${donorPledges.email}) = ${email}`;

export async function donorHasPledges(email: string, database: Database = defaultDb): Promise<boolean> {
  const row = await database.query.donorPledges.findFirst({ columns: { id: true }, where: byEmail(email) });
  return Boolean(row);
}

/** Endereço da Arca para o que o benfeitor não altera sozinho e para os avisos de alteração. */
export function arcaContactEmail(): string {
  const configured = process.env.ARCA_CONTACT_EMAIL?.trim();
  if (configured) return configured;
  const from = process.env.RESEND_FROM?.trim() ?? "";
  const match = /<([^<>\s]+@[^<>\s]+)>/.exec(from) ?? /^([^<>\s]+@[^<>\s]+)$/.exec(from);
  return match?.[1] ?? "contato@arcaprovidencia.com.br";
}

async function ledgerRows(pledgeIds: string[], database: Database | Tx): Promise<Map<string, LedgerRow[]>> {
  const result = new Map<string, LedgerRow[]>();
  if (!pledgeIds.length) return result;
  const [rows, reminders, instructions] = await Promise.all([
    database.query.donorPaymentLedger.findMany({ where: inArray(donorPaymentLedger.pledge_id, pledgeIds) }),
    database.query.donorReminderSends.findMany({
      columns: { pledge_id: true, competencia: true },
      where: inArray(donorReminderSends.pledge_id, pledgeIds),
    }),
    database.query.donorMonthlyInstructionSends.findMany({
      columns: { pledge_id: true, receipt_competencia: true },
      where: and(
        inArray(donorMonthlyInstructionSends.pledge_id, pledgeIds),
        inArray(donorMonthlyInstructionSends.status, ["sent", "sending", "uncertain"])
      ),
    }),
  ]);
  const reminded = new Set(reminders.map((row) => `${row.pledge_id}:${row.competencia}`));
  const instructed = new Set(instructions.map((row) => `${row.pledge_id}:${row.receipt_competencia}`));
  for (const row of rows) {
    const key = `${row.pledge_id}:${row.competencia}`;
    const list = result.get(row.pledge_id) ?? [];
    list.push({
      id: row.id,
      competencia: row.competencia,
      due_date: row.due_date,
      expected_value: row.expected_value,
      receipt_path: row.receipt_path,
      receipt_name: row.receipt_name,
      receipt_uploaded_at: row.receipt_uploaded_at,
      status: row.status,
      confirmed_by: row.confirmed_by,
      confirmed_at: row.confirmed_at,
      has_reminder: reminded.has(key),
      has_instructions: instructed.has(key),
    });
    result.set(row.pledge_id, list);
  }
  return result;
}

function summarize(pledge: Pledge, rows: LedgerRow[], now: Date): DonorContribution {
  const today = saoPauloDate(now);
  const base = {
    id: pledge.id,
    frequencia: pledge.frequencia,
    valor: pledge.valor,
    created_at: pledge.created_at,
    duracao: pledge.duracao,
    dia_vencimento: pledge.dia_vencimento,
    data_pagamento: pledge.data_pagamento,
  };
  if (pledge.frequencia !== "mensal") {
    return { ...base, last_competencia: null, ended: false, next_due: null, changes_from: null };
  }

  const last = lastCompetence(pledge);
  const ended = last !== null && last < today.slice(0, 7);
  const upcoming = rows
    .filter((row) => row.due_date >= today && (last === null || row.competencia <= last))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  const projected = upcoming ? null : nextOccurrence(pledge, now);
  const next_due = upcoming
    ? { competencia: upcoming.competencia, due_date: upcoming.due_date, expected_value: upcoming.expected_value }
    : projected && (last === null || projected.competence <= last)
      ? { competencia: projected.competence, due_date: projected.dueDate, expected_value: pledge.valor }
      : null;
  const from = changesFromCompetence(today, rows);
  return {
    ...base,
    last_competencia: last,
    ended,
    next_due,
    changes_from: !ended && (last === null || from <= last) ? from : null,
  };
}

function contactOf(pledge: Pledge): DonorContact {
  return {
    nome: pledge.nome,
    cpf_masked: maskCpf(pledge.cpf),
    email: pledge.email.trim().toLowerCase(),
    telefone: pledge.telefone ?? "",
    cep: pledge.cep ?? "",
    endereco: pledge.endereco ?? "",
    residence_city: pledge.residence_city ?? "",
    residence_state: pledge.residence_state ?? "",
    priorado_capela: pledge.priorado_capela ?? "",
  };
}

/** Tudo o que o painel mostra para um e-mail, ou null quando não há cadastro. */
export async function loadDonorSelfService(
  email: string,
  now = new Date(),
  database: Database = defaultDb
): Promise<DonorSelfServiceData | null> {
  const pledges = await database.query.donorPledges.findMany({
    where: byEmail(email),
    orderBy: [desc(donorPledges.created_at)],
  });
  if (!pledges.length) return null;
  const rows = await ledgerRows(pledges.filter((p) => p.frequencia === "mensal").map((p) => p.id), database);
  const contributions = pledges.map((pledge) => summarize(pledge, rows.get(pledge.id) ?? [], now));
  // Mensais ativas primeiro, depois as demais, cada grupo do mais recente ao mais antigo.
  const rank = (c: DonorContribution) => (c.frequencia === "mensal" && !c.ended ? 0 : 1);
  contributions.sort((a, b) => rank(a) - rank(b));
  const latest = pledges[0];
  return {
    firstName: latest.nome.trim().split(/\s+/)[0] || "Benfeitor",
    contact: contactOf(latest),
    contributions,
    contactEmail: arcaContactEmail(),
  };
}

export type TermsChangeResult =
  | { ok: true; contribution: DonorContribution; effectiveFrom: string; changes: DonorChange[]; donorName: string }
  | { ok: false; reason: "not_found" | "not_editable" | "unchanged" | "invalid_day" };

/**
 * Troca valor e dia de uma contribuição mensal a partir do mês seguinte. Antes,
 * grava as parcelas dos meses anteriores que ainda não existiam com os termos antigos.
 */
export async function changeContributionTerms(
  email: string,
  input: { pledge_id: string; valor: number; dia_vencimento: number },
  now = new Date(),
  database: Database = defaultDb
): Promise<TermsChangeResult> {
  const today = saoPauloDate(now);
  return database.transaction(async (tx) => {
    // Serializa com o job que cria as parcelas (`FOR SHARE` em donor_pledges).
    const locked = await tx.execute(sql`
      SELECT id FROM donor_pledges
      WHERE id = ${input.pledge_id}::uuid AND lower(email) = ${email} AND frequencia = 'mensal'
      FOR UPDATE
    `);
    if (!(locked as unknown as { id: string }[]).length) return { ok: false, reason: "not_found" } as const;
    const pledge = await tx.query.donorPledges.findFirst({ where: eq(donorPledges.id, input.pledge_id) });
    if (!pledge) return { ok: false, reason: "not_found" } as const;

    const rows = (await ledgerRows([pledge.id], tx)).get(pledge.id) ?? [];
    const current = summarize(pledge, rows, now);
    if (!current.changes_from) return { ok: false, reason: "not_editable" } as const;
    // Os dias públicos do cadastro; um dia escolhido antes pela Arca continua permitido.
    const days: number[] = [...PUBLIC_MONTHLY_DUE_DAYS];
    if (!days.includes(input.dia_vencimento) && input.dia_vencimento !== pledge.dia_vencimento) {
      return { ok: false, reason: "invalid_day" } as const;
    }
    if (pledge.valor === input.valor && pledge.dia_vencimento === input.dia_vencimento) {
      return { ok: false, reason: "unchanged" } as const;
    }

    const settings = await tx.query.donorLedgerSettings.findFirst({ columns: { launch_competencia: true } });
    const before: TermsPledge = pledge;
    const after: TermsPledge = { ...pledge, valor: input.valor, dia_vencimento: input.dia_vencimento };
    const plan = planTermsChange({
      before,
      after,
      rows,
      today,
      changesFrom: current.changes_from,
      firstMonth: settings?.launch_competencia ?? today.slice(0, 7),
    });

    if (plan.freeze.length) {
      await tx.insert(donorPaymentLedger)
        .values(plan.freeze.map((row) => ({ pledge_id: pledge.id, ...row })))
        .onConflictDoNothing({ target: [donorPaymentLedger.pledge_id, donorPaymentLedger.competencia] });
    }
    await tx.update(donorPledges)
      .set({ valor: input.valor, dia_vencimento: input.dia_vencimento })
      .where(eq(donorPledges.id, pledge.id));
    const stamp = now.toISOString();
    for (const update of plan.updates) {
      await tx.update(donorPaymentLedger)
        .set({ due_date: update.due_date, expected_value: update.expected_value, updated_at: stamp })
        .where(eq(donorPaymentLedger.id, update.id));
    }
    if (plan.removals.length) {
      await tx.delete(donorPaymentLedger).where(inArray(donorPaymentLedger.id, plan.removals));
    }

    const changes: DonorChange[] = [];
    if (pledge.valor !== input.valor) {
      changes.push({ field: "valor", old_value: String(pledge.valor), new_value: String(input.valor), effective_from: current.changes_from });
    }
    if (pledge.dia_vencimento !== input.dia_vencimento) {
      changes.push({
        field: "dia_vencimento",
        old_value: String(pledge.dia_vencimento),
        new_value: String(input.dia_vencimento),
        effective_from: current.changes_from,
      });
    }
    await tx.insert(donorPledgeChanges).values(changes.map((change) => ({ pledge_id: pledge.id, actor: "donor" as const, ...change })));

    const updatedPledge = { ...pledge, valor: input.valor, dia_vencimento: input.dia_vencimento };
    const updatedRows = (await ledgerRows([pledge.id], tx)).get(pledge.id) ?? [];
    return {
      ok: true,
      contribution: summarize(updatedPledge, updatedRows, now),
      effectiveFrom: current.changes_from,
      changes,
      donorName: pledge.nome,
    } as const;
  });
}

export type ContactChangeResult =
  | { ok: true; contact: DonorContact; changes: DonorChange[] }
  | { ok: false; reason: "not_found" | "unchanged" };

/** Atualiza os dados de contato de todos os cadastros do e-mail. */
export async function changeDonorContact(
  email: string,
  input: DonorContactInput,
  database: Database = defaultDb
): Promise<ContactChangeResult> {
  return database.transaction(async (tx) => {
    const pledges = await tx.query.donorPledges.findMany({
      where: byEmail(email),
      orderBy: [desc(donorPledges.created_at)],
    });
    if (!pledges.length) return { ok: false, reason: "not_found" } as const;

    const before = contactOf(pledges[0]);
    const fields = Object.keys(input) as (keyof DonorContactInput)[];
    const differs = (pledge: Pledge, field: keyof DonorContactInput) => (pledge[field] ?? "") !== input[field];
    // Um campo conta como alterado se mudar em qualquer cadastro; o valor antigo é o do mais recente.
    const changes: DonorChange[] = fields
      .filter((field) => pledges.some((pledge) => differs(pledge, field)))
      .map((field) => ({ field, old_value: before[field] || null, new_value: input[field], effective_from: null }));
    if (!changes.length) return { ok: false, reason: "unchanged" } as const;

    await tx.update(donorPledges).set({ ...input, residence_source: "confirmed" }).where(byEmail(email));
    const history = pledges.flatMap((pledge) =>
      fields
        .filter((field) => differs(pledge, field))
        .map((field) => ({
          pledge_id: pledge.id,
          actor: "donor" as const,
          field,
          old_value: pledge[field] || null,
          new_value: input[field],
        }))
    );
    if (history.length) await tx.insert(donorPledgeChanges).values(history);
    return { ok: true, contact: { ...before, ...input }, changes } as const;
  });
}
