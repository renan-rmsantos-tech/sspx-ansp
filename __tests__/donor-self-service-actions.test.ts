// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: [] as Promise<unknown>[],
  session: { email: null as string | null, expired: false },
  service: {
    arcaContactEmail: vi.fn(() => "contato@arcaprovidencia.com.br"),
    donorHasPledges: vi.fn(),
    changeContributionTerms: vi.fn(),
    changeDonorContact: vi.fn(),
  },
  tokens: { issueDonorAccessToken: vi.fn(), consumeDonorAccessToken: vi.fn() },
  emails: {
    sendDonorAccessLinkEmail: vi.fn(),
    sendDonorChangeConfirmationEmail: vi.fn(),
    sendDonorChangeNoticeEmail: vi.fn(),
  },
  startDonorSession: vi.fn(),
  endDonorSession: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: (task: () => Promise<unknown>) => mocks.pending.push(task()),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/donor-self-service/service", () => mocks.service);
vi.mock("@/lib/donor-self-service/tokens", () => mocks.tokens);
vi.mock("@/lib/donor-self-service/emails", () => mocks.emails);
vi.mock("@/lib/donor-self-service/session", () => ({
  readDonorSession: async () => mocks.session,
  startDonorSession: mocks.startDonorSession,
  endDonorSession: mocks.endDonorSession,
}));

import {
  enterDonorSelfService,
  requestDonorAccessLink,
  updateDonorContact,
  updateDonorContribution,
} from "@/app/benfeitor/_actions/donor-self-service-actions";
import { resetAccountEmailLimit } from "@/lib/applicant/email-rate-limit";
import { resetThrottle } from "@/lib/auth/throttle";
import { resetDonorLinkRequests } from "@/lib/donor-self-service/throttle";

const email = "maria.almeida@example.com";
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const settle = () => Promise.all(mocks.pending.splice(0));

const contact = {
  telefone: "(11) 98765-4321",
  cep: "13250-000",
  endereco: "Rua São José, 120",
  residence_city: "Itatiba",
  residence_state: "SP",
  priorado_capela: "nenhuma",
};

beforeEach(() => {
  vi.stubEnv("DONOR_SELF_SERVICE", "true");
  vi.clearAllMocks();
  mocks.pending.length = 0;
  mocks.session.email = email;
  mocks.session.expired = false;
  resetAccountEmailLimit();
  resetThrottle();
  resetDonorLinkRequests();
});

afterEach(() => vi.unstubAllEnvs());

describe("requestDonorAccessLink", () => {
  it("answers the same way whether or not the e-mail is a donor", async () => {
    mocks.service.donorHasPledges.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mocks.tokens.issueDonorAccessToken.mockResolvedValue("token");

    const known = await requestDonorAccessLink({ error: null }, form({ email: " Maria.Almeida@Example.com " }));
    const unknown = await requestDonorAccessLink({ error: null }, form({ email: "ninguem@example.com" }));
    await settle();

    expect(known).toEqual({ error: null, requestedFor: email });
    expect(unknown).toEqual({ error: null, requestedFor: "ninguem@example.com" });
    expect(mocks.emails.sendDonorAccessLinkEmail).toHaveBeenCalledTimes(1);
    expect(mocks.emails.sendDonorAccessLinkEmail).toHaveBeenCalledWith(email, "token");
  });

  it("sends at most one link per minute to the same e-mail", async () => {
    mocks.service.donorHasPledges.mockResolvedValue(true);
    mocks.tokens.issueDonorAccessToken.mockResolvedValue("token");
    await requestDonorAccessLink({ error: null }, form({ email }));
    await requestDonorAccessLink({ error: null }, form({ email }));
    await settle();
    expect(mocks.emails.sendDonorAccessLinkEmail).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid e-mail and stays off without the flag", async () => {
    expect(await requestDonorAccessLink({ error: null }, form({ email: "nao-e-email" })))
      .toEqual({ error: "Informe um e-mail válido." });
    vi.stubEnv("DONOR_SELF_SERVICE", "false");
    expect((await requestDonorAccessLink({ error: null }, form({ email }))).error).toMatch(/não está disponível/);
  });

  it("limits link requests from one address", async () => {
    mocks.service.donorHasPledges.mockResolvedValue(false);
    for (let i = 0; i < 10; i++) {
      await requestDonorAccessLink({ error: null }, form({ email: `pessoa${i}@example.com` }));
    }
    expect((await requestDonorAccessLink({ error: null }, form({ email }))).error).toMatch(/Muitos pedidos/);
  });
});

describe("enterDonorSelfService", () => {
  it("starts the session and redirects to the panel with a valid link", async () => {
    mocks.tokens.consumeDonorAccessToken.mockResolvedValue(email);
    mocks.service.donorHasPledges.mockResolvedValue(true);
    await expect(enterDonorSelfService({ error: null }, form({ token: "abc" })))
      .rejects.toThrow("REDIRECT:/benfeitor/minha-doacao");
    expect(mocks.startDonorSession).toHaveBeenCalledWith(email);
  });

  it("refuses a used or expired link without a session", async () => {
    mocks.tokens.consumeDonorAccessToken.mockResolvedValue(null);
    expect((await enterDonorSelfService({ error: null }, form({ token: "abc" }))).error).toMatch(/inválido/);
    expect(mocks.startDonorSession).not.toHaveBeenCalled();
  });
});

describe("updateDonorContribution", () => {
  const input = { pledge_id: "8d2f6b1e-4c3a-4f5e-9a1b-2c3d4e5f6a7b", valor: 300, dia_vencimento: 20 };

  it("needs a live session", async () => {
    mocks.session.email = null;
    expect(await updateDonorContribution(input)).toMatchObject({ success: false, errors: { _form: expect.stringMatching(/acesso terminou/) } });
    expect(mocks.service.changeContributionTerms).not.toHaveBeenCalled();
  });

  it("validates the amount", async () => {
    expect(await updateDonorContribution({ ...input, valor: 0 })).toMatchObject({ errors: { valor: expect.any(String) } });
    expect(await updateDonorContribution({ ...input, valor: 10.555 })).toMatchObject({ errors: { valor: expect.any(String) } });
  });

  it("saves for the session's e-mail and notifies the donor and the Arca", async () => {
    const changes = [{ field: "valor", old_value: "200", new_value: "300", effective_from: "2027-01" }];
    mocks.service.changeContributionTerms.mockResolvedValue({
      ok: true, contribution: { id: input.pledge_id }, effectiveFrom: "2027-01", changes, donorName: "Maria Almeida",
    });
    expect(await updateDonorContribution(input)).toMatchObject({ success: true, effectiveFrom: "2027-01" });
    await settle();
    expect(mocks.service.changeContributionTerms).toHaveBeenCalledWith(email, input);
    expect(mocks.emails.sendDonorChangeConfirmationEmail).toHaveBeenCalledWith(email, changes, "contato@arcaprovidencia.com.br");
    expect(mocks.emails.sendDonorChangeNoticeEmail).toHaveBeenCalledWith(
      "contato@arcaprovidencia.com.br", { nome: "Maria Almeida", email }, changes
    );
  });

  it("explains a rejected change", async () => {
    mocks.service.changeContributionTerms.mockResolvedValue({ ok: false, reason: "invalid_day" });
    expect(await updateDonorContribution(input)).toMatchObject({ errors: { _form: expect.stringMatching(/dias de pagamento/) } });
    expect(mocks.emails.sendDonorChangeNoticeEmail).not.toHaveBeenCalled();
  });
});

describe("updateDonorContact", () => {
  it("reports each invalid field", async () => {
    const result = await updateDonorContact({ ...contact, telefone: " ", cep: "123", priorado_capela: "inventado" });
    expect(result).toMatchObject({
      success: false,
      errors: { telefone: "Informe seu telefone.", cep: expect.any(String), priorado_capela: expect.any(String) },
    });
  });

  it("saves trimmed data for every pledge of the session's e-mail", async () => {
    mocks.service.changeDonorContact.mockResolvedValue({
      ok: true, contact: { ...contact, nome: "Maria Almeida", email }, changes: [{ field: "telefone" }],
    });
    expect(await updateDonorContact({ ...contact, endereco: "  Rua São José, 120  " })).toMatchObject({ success: true });
    await settle();
    expect(mocks.service.changeDonorContact).toHaveBeenCalledWith(email, contact);
    expect(mocks.emails.sendDonorChangeNoticeEmail).toHaveBeenCalled();
  });
});
