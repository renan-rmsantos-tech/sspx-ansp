/** Contratos entre as páginas de autoatendimento do benfeitor e suas server actions. */

export type DonorAccessFormState = {
  error: string | null;
  /** E-mail informado; a resposta é a mesma exista ou não um cadastro. */
  requestedFor?: string;
};

export type DonorEnterState = { error: string | null };

export type DonorContribution = {
  id: string;
  frequencia: "mensal" | "unica";
  valor: number;
  created_at: string;
  duracao: "um_ano" | "indeterminado" | null;
  dia_vencimento: number | null;
  /** Última competência (AAAA-MM) de um compromisso de um ano. */
  last_competencia: string | null;
  /** O compromisso de um ano já terminou. */
  ended: boolean;
  next_due: { competencia: string; due_date: string; expected_value: number } | null;
  /** Primeira competência (AAAA-MM) que uma alteração de valor ou dia passa a valer. */
  changes_from: string | null;
  /** Data informada no cadastro de uma contribuição única. */
  data_pagamento: string | null;
};

export type DonorContact = {
  nome: string;
  cpf_masked: string;
  email: string;
  telefone: string;
  cep: string;
  endereco: string;
  residence_city: string;
  residence_state: string;
  priorado_capela: string;
};

export type DonorSelfServiceData = {
  firstName: string;
  contact: DonorContact;
  contributions: DonorContribution[];
  /** Endereço para pedidos que o benfeitor não faz sozinho. */
  contactEmail: string;
};

export type DonorContributionInput = {
  pledge_id: string;
  valor: number;
  dia_vencimento: number;
};

export type DonorContributionResult =
  | { success: true; contribution: DonorContribution; effectiveFrom: string }
  | { success: false; errors: Record<string, string> };

export type DonorContactInput = Omit<DonorContact, "nome" | "cpf_masked" | "email">;

export type DonorContactResult =
  | { success: true; contact: DonorContact }
  | { success: false; errors: Record<string, string> };
