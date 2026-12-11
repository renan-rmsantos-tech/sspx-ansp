import type {
  DonorAccessFormState,
  DonorContribution,
  DonorEnterState,
  DonorSelfServiceData,
} from "@/lib/donor-self-service/types";

export const donorEmail = "maria.almeida@example.com";

export const accessSent: DonorAccessFormState = { error: null, requestedFor: donorEmail };

export const accessRateLimited: DonorAccessFormState = {
  error: "Muitos pedidos de link em pouco tempo. Aguarde alguns minutos e tente novamente.",
};

export const enterInvalid: DonorEnterState = {
  error: "Este link é inválido, já foi usado ou expirou. Peça um novo link com o seu e-mail.",
};

/** Contribuição mensal de um ano, com o pagamento de dezembro ainda em aberto. */
export const monthly: DonorContribution = {
  id: "8d2f6b1e-4c3a-4f5e-9a1b-2c3d4e5f6a7b",
  frequencia: "mensal",
  valor: 200,
  created_at: "2026-03-14T13:20:00.000Z",
  duracao: "um_ano",
  dia_vencimento: 15,
  last_competencia: "2027-02",
  ended: false,
  next_due: { competencia: "2026-12", due_date: "2026-12-15", expected_value: 200 },
  changes_from: "2027-01",
  data_pagamento: null,
};

/** A administração escolheu um dia fora das opções públicas. */
export const monthlyAdminDay: DonorContribution = {
  ...monthly,
  id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  valor: 350,
  created_at: "2025-09-03T15:40:00.000Z",
  duracao: "indeterminado",
  dia_vencimento: 5,
  last_competencia: null,
  next_due: { competencia: "2027-01", due_date: "2027-01-05", expected_value: 350 },
  changes_from: "2027-02",
};

export const oneTime: DonorContribution = {
  id: "9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a",
  frequencia: "unica",
  valor: 500,
  created_at: "2025-11-20T18:05:00.000Z",
  duracao: null,
  dia_vencimento: null,
  last_competencia: null,
  ended: false,
  next_due: null,
  changes_from: null,
  data_pagamento: "2025-11-20",
};

export const endedYear: DonorContribution = {
  ...monthly,
  id: "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f",
  valor: 80,
  created_at: "2025-07-02T10:00:00.000Z",
  dia_vencimento: 10,
  last_competencia: "2026-07",
  ended: true,
  next_due: null,
  changes_from: null,
};

export const panelData: DonorSelfServiceData = {
  firstName: "Maria",
  contact: {
    nome: "Maria Aparecida Almeida",
    cpf_masked: "***.456.789-**",
    email: donorEmail,
    telefone: "(11) 98765-4321",
    cep: "13250-000",
    endereco: "Rua São José, 120, Centro",
    residence_city: "Itatiba",
    residence_state: "SP",
    priorado_capela: "sp-sao-paulo-padre-anchieta",
  },
  contributions: [monthly],
  contactEmail: "contato@arcaprovidencia.com.br",
};

export const panelManyData: DonorSelfServiceData = {
  ...panelData,
  contributions: [monthly, monthlyAdminDay, oneTime, endedYear],
};

export const savedContribution: DonorContribution = { ...monthly, valor: 300, dia_vencimento: 20 };

export const contributionErrors = { _form: "Não foi possível salvar agora. Tente novamente em alguns minutos." };

/** Cadastro antigo sem telefone: o formulário pede o dado ao salvar. */
export const panelMissingPhoneData: DonorSelfServiceData = {
  ...panelData,
  contact: { ...panelData.contact, telefone: "" },
};

export const contactErrors = { telefone: "Informe seu telefone." };
