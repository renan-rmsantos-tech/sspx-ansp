// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";

const databaseUrl = process.env.DATABASE_URL_TEST;
const integration = describe.skipIf(!databaseUrl);

let db: typeof import("@/lib/db").db;
let schema: typeof import("@/lib/db/schema");
let service: typeof import("@/lib/donor-self-service/service");
let tokens: typeof import("@/lib/donor-self-service/tokens");
let reminders: typeof import("@/lib/email/send-donor-reminder");
const pledgeIds: string[] = [];
const emails: string[] = [];
const now = new Date("2026-12-10T15:00:00Z");

integration("donor self-service with PostgreSQL", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", databaseUrl!);
    ({ db } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    service = await import("@/lib/donor-self-service/service");
    tokens = await import("@/lib/donor-self-service/tokens");
    reminders = await import("@/lib/email/send-donor-reminder");
    await db.insert(schema.donorLedgerSettings).values({ id: 1, launch_competencia: "2026-12" }).onConflictDoNothing();
  });

  afterAll(async () => {
    if (db) {
      if (pledgeIds.length) await db.delete(schema.donorPledges).where(inArray(schema.donorPledges.id, pledgeIds));
      if (emails.length) await db.delete(schema.donorAccessTokens).where(inArray(schema.donorAccessTokens.email, emails));
      await db.$client.end();
    }
    vi.unstubAllEnvs();
  });

  function newEmail() {
    const email = `${randomUUID()}@example.test`;
    emails.push(email);
    return email;
  }

  async function createMonthly(email: string, overrides: Partial<typeof schema.donorPledges.$inferInsert> = {}) {
    const id = randomUUID();
    pledgeIds.push(id);
    await db.insert(schema.donorPledges).values({
      id,
      nome: "Cadastro sintético de teste",
      cpf: "000.000.000-00",
      email,
      frequencia: "mensal",
      duracao: "indeterminado",
      dia_vencimento: 15,
      valor: 200,
      telefone: "(11) 1111-1111",
      cep: "13250-000",
      endereco: "Rua A, 1",
      residence_city: "Itatiba",
      residence_state: "SP",
      priorado_capela: "nenhuma",
      lembrete_canal: "email",
      created_at: "2026-10-01T12:00:00Z",
      ...overrides,
    });
    return id;
  }

  const ledgerFor = (id: string) =>
    db.query.donorPaymentLedger.findMany({ where: eq(schema.donorPaymentLedger.pledge_id, id) });

  it("changes value and day from next month and keeps December, whose reminder already went out", async () => {
    const email = newEmail();
    const id = await createMonthly(email.toUpperCase());
    await db.insert(schema.donorPaymentLedger).values([
      { pledge_id: id, competencia: "2026-12", due_date: "2026-12-15", expected_value: 200 },
      { pledge_id: id, competencia: "2027-01", due_date: "2027-01-15", expected_value: 200 },
    ]);
    await db.insert(schema.donorReminderSends).values({
      pledge_id: id, competencia: "2026-12", kind: "10d", due_date: "2026-12-15",
      status: "sent", sent_at: "2026-12-05T12:00:00Z", provider_idempotency_key: `test-${id}-10d`,
    });

    const result = await service.changeContributionTerms(email, { pledge_id: id, valor: 300, dia_vencimento: 20 }, now, db);
    expect(result).toMatchObject({ ok: true, effectiveFrom: "2027-01" });

    const pledge = await db.query.donorPledges.findFirst({ where: eq(schema.donorPledges.id, id) });
    expect(pledge).toMatchObject({ valor: 300, dia_vencimento: 20 });
    const rows = Object.fromEntries((await ledgerFor(id)).map((row) => [row.competencia, row]));
    expect(rows["2026-12"]).toMatchObject({ due_date: "2026-12-15", expected_value: 200 });
    expect(rows["2027-01"]).toMatchObject({ due_date: "2027-01-20", expected_value: 300 });

    const history = await db.query.donorPledgeChanges.findMany({ where: eq(schema.donorPledgeChanges.pledge_id, id) });
    expect(history.map((row) => [row.field, row.old_value, row.new_value, row.effective_from]).sort()).toEqual([
      ["dia_vencimento", "15", "20", "2027-01"],
      ["valor", "200", "300", "2027-01"],
    ]);

    const panel = await service.loadDonorSelfService(email, now, db);
    expect(panel?.contributions[0]).toMatchObject({
      valor: 300,
      dia_vencimento: 20,
      changes_from: "2027-01",
      next_due: { competencia: "2026-12", due_date: "2026-12-15", expected_value: 200 },
    });

    // O lembrete de 5 dias de dezembro segue a parcela (dia 15), não o novo dia do cadastro.
    vi.stubEnv("RESEND_API_KEY", "");
    const counts = await reminders.runDailyDonorReminders(now, db);
    expect(counts.expired).toBe(0);
    const send = await db.query.donorReminderSends.findFirst({
      where: and(eq(schema.donorReminderSends.pledge_id, id), eq(schema.donorReminderSends.kind, "5d")),
    });
    expect(send).toMatchObject({ competencia: "2026-12", due_date: "2026-12-15" });
  });

  it("creates a missing current-month row with the old terms before changing", async () => {
    const email = newEmail();
    const id = await createMonthly(email);
    const result = await service.changeContributionTerms(email, { pledge_id: id, valor: 80, dia_vencimento: 15 }, now, db);
    expect(result.ok).toBe(true);
    const rows = await ledgerFor(id);
    expect(rows).toEqual([expect.objectContaining({ competencia: "2026-12", due_date: "2026-12-15", expected_value: 200 })]);
  });

  it("refuses another donor's pledge, an unchanged edit and a day outside the options", async () => {
    const email = newEmail();
    const id = await createMonthly(email);
    expect(await service.changeContributionTerms(newEmail(), { pledge_id: id, valor: 300, dia_vencimento: 15 }, now, db))
      .toEqual({ ok: false, reason: "not_found" });
    expect(await service.changeContributionTerms(email, { pledge_id: id, valor: 200, dia_vencimento: 15 }, now, db))
      .toEqual({ ok: false, reason: "unchanged" });
    expect(await service.changeContributionTerms(email, { pledge_id: id, valor: 200, dia_vencimento: 7 }, now, db))
      .toEqual({ ok: false, reason: "invalid_day" });
  });

  it("updates the contact data of every pledge with the same e-mail", async () => {
    const email = newEmail();
    const first = await createMonthly(email);
    const second = await createMonthly(email.toUpperCase(), { telefone: null, created_at: "2026-11-01T12:00:00Z" });
    const input = {
      telefone: "(11) 2222-2222", cep: "13250-000", endereco: "Rua B, 2",
      residence_city: "Itatiba", residence_state: "SP", priorado_capela: "nenhuma",
    };
    const result = await service.changeDonorContact(email, input, db);
    expect(result).toMatchObject({ ok: true, changes: [{ field: "telefone" }, { field: "endereco" }] });
    for (const id of [first, second]) {
      expect(await db.query.donorPledges.findFirst({ where: eq(schema.donorPledges.id, id) }))
        .toMatchObject({ telefone: "(11) 2222-2222", endereco: "Rua B, 2", residence_source: "confirmed" });
    }
    expect(await service.changeDonorContact(email, input, db)).toEqual({ ok: false, reason: "unchanged" });
  });

  it("consumes an access link only once and never after it expires", async () => {
    const email = newEmail();
    const token = await tokens.issueDonorAccessToken(email, now);
    expect(await tokens.consumeDonorAccessToken(token, now)).toBe(email);
    expect(await tokens.consumeDonorAccessToken(token, now)).toBeNull();
    const late = await tokens.issueDonorAccessToken(email, now);
    expect(await tokens.consumeDonorAccessToken(late, new Date(now.getTime() + 31 * 60 * 1000))).toBeNull();
  });
});
