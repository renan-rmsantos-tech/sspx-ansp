/**
 * Regras puras da alteração de valor e dia feita pelo benfeitor. A alteração
 * vale a partir do mês seguinte e nunca toca uma parcela que o benfeitor ou a
 * Arca já tratou (lembrete, instruções, comprovante ou conferência).
 */
import { occurrenceForMonth, saoPauloDate, type RecurrencePledge } from "@/lib/donor-recurrence";

/** "2026-12" → "2027-01". Local para manter este módulo sem acesso ao banco. */
function nextMonth(month: string): string {
  const [year, part] = month.split("-").map(Number);
  return part === 12 ? `${year + 1}-01` : `${year}-${String(part + 1).padStart(2, "0")}`;
}

export type TermsPledge = RecurrencePledge & { valor: number };

export type LedgerRow = {
  id: string;
  competencia: string;
  due_date: string;
  expected_value: number;
  receipt_path: string | null;
  receipt_name: string | null;
  receipt_uploaded_at: string | null;
  status: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  /** Algum lembrete desta competência já foi reservado ou enviado. */
  has_reminder: boolean;
  /** As instruções mensais citando esta competência já saíram ou podem ter saído. */
  has_instructions: boolean;
};

/** Uma parcela fica como está depois que alguém agiu sobre ela ou já venceu. */
export function isLedgerRowLocked(row: LedgerRow, today: string): boolean {
  return (
    row.due_date <= today ||
    row.receipt_path !== null ||
    row.receipt_name !== null ||
    row.receipt_uploaded_at !== null ||
    row.status !== "pendente" ||
    row.confirmed_by !== null ||
    row.confirmed_at !== null ||
    row.has_reminder ||
    row.has_instructions
  );
}

/** Primeira competência a partir do mês seguinte cuja parcela ainda pode mudar. */
export function changesFromCompetence(today: string, rows: LedgerRow[]): string {
  const byMonth = new Map(rows.map((row) => [row.competencia, row]));
  let month = nextMonth(today.slice(0, 7));
  for (let guard = 0; guard < 24; guard++) {
    const row = byMonth.get(month);
    if (!row || !isLedgerRowLocked(row, today)) return month;
    month = nextMonth(month);
  }
  return month;
}

/** Última competência de um compromisso de um ano; null quando não tem prazo. */
export function lastCompetence(pledge: RecurrencePledge): string | null {
  if (pledge.frequencia !== "mensal" || pledge.duracao !== "um_ano") return null;
  let month = saoPauloDate(pledge.created_at).slice(0, 7);
  // O primeiro pagamento cai no mês do cadastro ou no seguinte.
  for (let guard = 0; guard < 2; guard++) {
    if (occurrenceForMonth(pledge, month)) {
      for (let i = 0; i < 11; i++) month = nextMonth(month);
      return month;
    }
    month = nextMonth(month);
  }
  return null;
}

export type TermsPlan = {
  /** Meses antes de `changesFrom` ainda sem parcela: nascem com os termos antigos. */
  freeze: { competencia: string; due_date: string; expected_value: number }[];
  updates: { id: string; due_date: string; expected_value: number }[];
  removals: string[];
};

/**
 * O que muda nas parcelas quando `before` passa a `after` a partir de `changesFrom`.
 * `firstMonth` é o primeiro mês que o razão cobre (`launch_competencia`).
 */
export function planTermsChange(input: {
  before: TermsPledge;
  after: TermsPledge;
  rows: LedgerRow[];
  today: string;
  changesFrom: string;
  firstMonth: string;
}): TermsPlan {
  const { before, after, rows, today, changesFrom, firstMonth } = input;
  const existing = new Set(rows.map((row) => row.competencia));
  const freeze: TermsPlan["freeze"] = [];
  for (let month = today.slice(0, 7); month < changesFrom; month = nextMonth(month)) {
    if (month < firstMonth || existing.has(month)) continue;
    const occurrence = occurrenceForMonth(before, month);
    if (occurrence) freeze.push({ competencia: month, due_date: occurrence.dueDate, expected_value: before.valor });
  }

  const updates: TermsPlan["updates"] = [];
  const removals: string[] = [];
  for (const row of rows) {
    if (row.competencia < changesFrom || isLedgerRowLocked(row, today)) continue;
    const occurrence = occurrenceForMonth(after, row.competencia);
    if (!occurrence) {
      removals.push(row.id);
    } else if (occurrence.dueDate !== row.due_date || after.valor !== row.expected_value) {
      updates.push({ id: row.id, due_date: occurrence.dueDate, expected_value: after.valor });
    }
  }
  return { freeze, updates, removals };
}

/** "123.456.789-09" → "***.456.789-**". */
export function maskCpf(cpf: string): string {
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) return "Não informado";
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

export function normalizeDonorEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}
