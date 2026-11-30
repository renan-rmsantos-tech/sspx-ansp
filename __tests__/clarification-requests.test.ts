import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("SESSION_SECRET", "c".repeat(48));

vi.mock("@/lib/db", async () => ({
  db: (await import("./helpers/fake-db")).fakeDb,
}));

const { mockRequireCapability, mockSendClarificationEmail, mockGetApplicant } = vi.hoisted(() => ({
  mockRequireCapability: vi.fn(),
  mockSendClarificationEmail: vi.fn(),
  mockGetApplicant: vi.fn(),
}));

vi.mock("@/lib/auth/authorization", () => ({ requireCapability: mockRequireCapability }));
vi.mock("@/lib/applicant/account-emails", () => ({ sendClarificationRequestEmail: mockSendClarificationEmail }));
vi.mock("@/lib/auth/applicant-session", () => ({ getApplicant: mockGetApplicant }));

import {
  cancelClarificationRequest,
  createClarificationRequest,
  getClarificationRequests,
  resendClarificationNotice,
  resolveClarificationRequest,
} from "@/app/admin/_actions/clarification-request-actions";
import { answerClarificationRequest } from "@/app/solicitar-bolsa/_actions/applicant-actions";
import { clarificationRequests } from "@/lib/db/schema";
import { inserted, queryFor, resetFakeDb, setReturning, updated } from "./helpers/fake-db";

const APP = { id: "app-1", status: "pendente", applicant_account_id: "acc-1", atualizada_em: "2026-11-28T10:00:00Z" };
const OPEN = {
  id: "cl-1",
  pergunta: "O aluguel declarado não bate com o extrato.",
  resposta: null,
  status: "aberta",
  created_at: "2026-11-27T12:00:00Z",
  notified_at: null,
  answered_at: null,
  resolved_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  resetFakeDb();
  mockRequireCapability.mockResolvedValue({ id: "admin-1", email: "a@x.com", role: "admin", ativo: true });
  mockSendClarificationEmail.mockResolvedValue(undefined);
  queryFor("applications").findFirst.mockResolvedValue(APP);
  queryFor("applicantAccounts").findFirst.mockResolvedValue({ email: "familia@example.com" });
  queryFor("clarificationRequests").findMany.mockResolvedValue([OPEN]);
});

describe("createClarificationRequest", () => {
  it("records the question with its author and e-mails every open question to the family", async () => {
    const result = await createClarificationRequest("app-1", { pergunta: "  O aluguel declarado não bate com o extrato.  " });

    expect(mockRequireCapability).toHaveBeenCalledWith("applications:clarify");
    expect(result).toMatchObject({
      success: true,
      emailSent: true,
      data: { accountEmail: "familia@example.com", updatedByFamilyAt: "2026-11-28T10:00:00Z" },
    });
    expect(inserted[0]).toMatchObject({
      table: clarificationRequests,
      values: { application_id: "app-1", pergunta: "O aluguel declarado não bate com o extrato.", created_by: "admin-1" },
    });
    expect(mockSendClarificationEmail).toHaveBeenCalledWith("familia@example.com", [OPEN.pergunta]);
    expect(updated[0]).toMatchObject({ table: clarificationRequests, values: { notified_at: expect.any(String) } });
  });

  it("keeps the question when the e-mail fails, without marking it as notified", async () => {
    mockSendClarificationEmail.mockRejectedValue(new Error("smtp down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await createClarificationRequest("app-1", { pergunta: "Explique a renda de outros." });

    expect(result).toMatchObject({ success: true, emailSent: false });
    expect(inserted).toHaveLength(1);
    expect(updated).toHaveLength(0);
  });

  it("validates the question and the application", async () => {
    expect(await createClarificationRequest("app-1", { pergunta: "   " })).toEqual({
      success: false,
      error: "Escreva o que a família precisa esclarecer.",
    });
    expect((await createClarificationRequest("app-1", { pergunta: "x".repeat(1001) })).success).toBe(false);

    queryFor("applications").findFirst.mockResolvedValue({ ...APP, status: "aprovada" });
    expect((await createClarificationRequest("app-1", { pergunta: "Dúvida" })).success).toBe(false);

    queryFor("applications").findFirst.mockResolvedValue({ ...APP, applicant_account_id: null });
    const noAccount = await createClarificationRequest("app-1", { pergunta: "Dúvida" });
    expect(noAccount.success).toBe(false);

    expect(inserted).toHaveLength(0);
    expect(mockSendClarificationEmail).not.toHaveBeenCalled();
  });

  it("is refused to staff without the capability", async () => {
    mockRequireCapability.mockRejectedValue(new Error("Você não tem permissão para realizar esta ação."));
    await expect(createClarificationRequest("app-1", { pergunta: "Dúvida" })).rejects.toThrow(/permissão/);
    await expect(getClarificationRequests("app-1")).rejects.toThrow(/permissão/);
    expect(inserted).toHaveLength(0);
  });
});

describe("resendClarificationNotice", () => {
  it("reports failure when there is nothing open to send", async () => {
    queryFor("clarificationRequests").findMany.mockResolvedValue([{ ...OPEN, status: "respondida" }]);
    const result = await resendClarificationNotice("app-1");
    expect(result.success).toBe(false);
    expect(mockSendClarificationEmail).not.toHaveBeenCalled();
  });
});

describe("closing a clarification", () => {
  it("resolves and cancels only from the allowed states", async () => {
    setReturning(clarificationRequests, [{ id: "cl-1" }]);
    expect((await resolveClarificationRequest("app-1", "cl-1")).success).toBe(true);
    expect(updated[0]).toMatchObject({ values: { status: "resolvida", resolved_by: "admin-1" } });

    expect((await cancelClarificationRequest("app-1", "cl-1")).success).toBe(true);
    expect(updated[1]).toMatchObject({ values: { status: "cancelada" } });

    setReturning(clarificationRequests, []);
    expect(await cancelClarificationRequest("app-1", "cl-1")).toEqual({
      success: false,
      error: "Este pedido já foi atualizado. Recarregue a página.",
    });
  });
});

describe("answerClarificationRequest", () => {
  beforeEach(() => {
    mockGetApplicant.mockResolvedValue({ id: "acc-1", email: "familia@example.com" });
    queryFor("clarificationRequests").findFirst.mockResolvedValue({
      id: "cl-1",
      status: "aberta",
      application: { applicant_account_id: "acc-1", status: "pendente" },
    });
    setReturning(clarificationRequests, [{ id: "cl-1" }]);
  });

  it("stores the family's answer", async () => {
    const result = await answerClarificationRequest("cl-1", "  O aluguel subiu em outubro.  ");

    expect(result).toEqual({ success: true, answeredAt: expect.any(String) });
    expect(updated[0]).toMatchObject({
      table: clarificationRequests,
      values: { status: "respondida", resposta: "O aluguel subiu em outubro.", answered_at: expect.any(String) },
    });
  });

  it("refuses another account's question, a decided application and an empty answer", async () => {
    queryFor("clarificationRequests").findFirst.mockResolvedValueOnce({
      id: "cl-1",
      status: "aberta",
      application: { applicant_account_id: "acc-2", status: "pendente" },
    });
    expect(await answerClarificationRequest("cl-1", "Resposta")).toEqual({
      success: false,
      error: "Pedido de esclarecimento não encontrado.",
    });

    queryFor("clarificationRequests").findFirst.mockResolvedValueOnce({
      id: "cl-1",
      status: "aberta",
      application: { applicant_account_id: "acc-1", status: "rejeitada" },
    });
    expect((await answerClarificationRequest("cl-1", "Resposta")).success).toBe(false);

    expect((await answerClarificationRequest("cl-1", "   ")).success).toBe(false);
    expect((await answerClarificationRequest("cl-1", "x".repeat(2001))).success).toBe(false);
    expect(updated).toHaveLength(0);
  });

  it("does not overwrite an answer already sent", async () => {
    setReturning(clarificationRequests, []);
    expect(await answerClarificationRequest("cl-1", "Outra resposta")).toEqual({
      success: false,
      error: "Este pedido já foi respondido ou encerrado.",
    });
  });

  it("requires a logged-in applicant", async () => {
    mockGetApplicant.mockResolvedValue(null);
    expect((await answerClarificationRequest("cl-1", "Resposta")).success).toBe(false);
    expect(updated).toHaveLength(0);
  });
});
