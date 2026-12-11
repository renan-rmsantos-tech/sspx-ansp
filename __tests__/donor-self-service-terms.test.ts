// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  changesFromCompetence,
  isLedgerRowLocked,
  lastCompetence,
  maskCpf,
  planTermsChange,
  type LedgerRow,
  type TermsPledge,
} from "@/lib/donor-self-service/terms";
import { selectScheduledDonorReminders } from "@/lib/email/donor-reminder-policy";

const pledge: TermsPledge = {
  id: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-03-14T13:20:00Z",
  frequencia: "mensal",
  duracao: "indeterminado",
  dia_vencimento: 15,
  valor: 200,
};

function row(competencia: string, overrides: Partial<LedgerRow> = {}): LedgerRow {
  return {
    id: `row-${competencia}`,
    competencia,
    due_date: `${competencia}-15`,
    expected_value: 200,
    receipt_path: null,
    receipt_name: null,
    receipt_uploaded_at: null,
    status: "pendente",
    confirmed_by: null,
    confirmed_at: null,
    has_reminder: false,
    has_instructions: false,
    ...overrides,
  };
}

describe("donor self-service ledger locks", () => {
  it("locks a row once it is due or someone acted on it", () => {
    const today = "2026-12-10";
    expect(isLedgerRowLocked(row("2027-01"), today)).toBe(false);
    expect(isLedgerRowLocked(row("2026-12", { due_date: "2026-12-10" }), today)).toBe(true);
    expect(isLedgerRowLocked(row("2027-01", { has_reminder: true }), today)).toBe(true);
    expect(isLedgerRowLocked(row("2027-01", { has_instructions: true }), today)).toBe(true);
    expect(isLedgerRowLocked(row("2027-01", { receipt_uploaded_at: "x" }), today)).toBe(true);
    expect(isLedgerRowLocked(row("2027-01", { status: "nao_identificado" }), today)).toBe(true);
  });

  it("starts changes next month, or later when next month's row is already handled", () => {
    expect(changesFromCompetence("2026-12-10", [row("2026-12"), row("2027-01")])).toBe("2027-01");
    expect(changesFromCompetence("2026-12-28", [row("2027-01", { has_reminder: true })])).toBe("2027-02");
    expect(changesFromCompetence("2026-12-10", [])).toBe("2027-01");
  });
});

describe("planTermsChange", () => {
  const base = { today: "2026-12-10", changesFrom: "2027-01", firstMonth: "2026-10" };

  it("keeps the current month and updates the open rows from the next month on", () => {
    const plan = planTermsChange({
      ...base,
      before: pledge,
      after: { ...pledge, valor: 300, dia_vencimento: 20 },
      rows: [row("2026-12"), row("2027-01")],
    });
    expect(plan.freeze).toEqual([]);
    expect(plan.updates).toEqual([{ id: "row-2027-01", due_date: "2027-01-20", expected_value: 300 }]);
    expect(plan.removals).toEqual([]);
  });

  it("creates a missing current-month row with the old terms before the change", () => {
    const plan = planTermsChange({ ...base, before: pledge, after: { ...pledge, valor: 300 }, rows: [] });
    expect(plan.freeze).toEqual([{ competencia: "2026-12", due_date: "2026-12-15", expected_value: 200 }]);
  });

  it("never touches a handled row, even after changesFrom", () => {
    const plan = planTermsChange({
      ...base,
      before: pledge,
      after: { ...pledge, valor: 300 },
      rows: [row("2027-01"), row("2027-02", { receipt_uploaded_at: "2026-12-01T00:00:00Z" })],
    });
    expect(plan.updates.map((update) => update.id)).toEqual(["row-2027-01"]);
  });

  it("removes an open row that falls outside a one-year commitment after a day change", () => {
    const yearly: TermsPledge = { ...pledge, duracao: "um_ano", created_at: "2026-02-14T13:00:00Z" };
    // Dia 15 → primeiro pagamento em fevereiro/2026, último em janeiro/2027.
    expect(lastCompetence(yearly)).toBe("2027-01");
    const plan = planTermsChange({
      ...base,
      today: "2026-12-10",
      changesFrom: "2027-01",
      before: yearly,
      after: { ...yearly, dia_vencimento: 10 },
      rows: [row("2027-01")],
    });
    // Com o dia 10 o compromisso começa em março/2026 e janeiro/2027 continua dentro dele.
    expect(plan.removals).toEqual([]);
    expect(plan.updates).toEqual([{ id: "row-2027-01", due_date: "2027-01-10", expected_value: 200 }]);
  });
});

describe("helpers", () => {
  it("masks the CPF", () => {
    expect(maskCpf("123.456.789-09")).toBe("***.456.789-**");
    expect(maskCpf("")).toBe("Não informado");
  });

  it("has no last month for an open-ended commitment", () => {
    expect(lastCompetence(pledge)).toBeNull();
  });
});

describe("reminders follow the ledger date", () => {
  const reminderPledge = { ...pledge, dia_vencimento: 20, lembrete_canal: "email" };
  const at = (date: string) => new Date(`${date}T15:00:00Z`);

  it("schedules a month kept on the old day by that row's date", () => {
    // O benfeitor trocou o dia 15 pelo 20 a partir de janeiro; dezembro ficou no dia 15.
    const ledger = (competence: string) => (competence === "2026-12" ? "2026-12-15" : undefined);
    expect(selectScheduledDonorReminders(reminderPledge, at("2026-12-10"), undefined, ledger))
      .toMatchObject([{ kind: "5d", occurrence: { competence: "2026-12", dueDate: "2026-12-15" } }]);
    expect(selectScheduledDonorReminders(reminderPledge, at("2026-12-15"), undefined, ledger)).toEqual([]);
  });

  it("uses the pledge day when the month has no row yet", () => {
    expect(selectScheduledDonorReminders(reminderPledge, at("2027-01-10")))
      .toMatchObject([{ kind: "10d", occurrence: { dueDate: "2027-01-20" } }]);
  });
});
