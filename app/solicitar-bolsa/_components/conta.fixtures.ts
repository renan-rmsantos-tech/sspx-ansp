import type { AccountFormState } from "../_actions/applicant-actions";
import type { ClarificationQuestion } from "./clarification-answers";
import type { MyApplicationData } from "./my-application";
import type { RequestedDocument } from "./requested-documents";

export const applicantEmail = "maria.almeida@example.com";

export const unverifiedLoginState: AccountFormState = {
  error: "Confirme seu e-mail antes de entrar. Procure a mensagem que enviamos, inclusive na caixa de spam.",
  unverifiedEmail: applicantEmail,
};

export const invalidLoginState: AccountFormState = { error: "E-mail ou senha incorretos." };

export const signUpErrorsState: AccountFormState = {
  error: null,
  fieldErrors: {
    email: "E-mail inválido.",
    password: "A senha precisa ter pelo menos 8 caracteres.",
  },
};

export const sentState: AccountFormState = { error: null, sentTo: applicantEmail };

export const invalidLinkState: AccountFormState = {
  error:
    "Este link é inválido, já foi usado ou expirou. Entre com seu e-mail e senha para receber um novo link de confirmação.",
};

export const submittedApplication: MyApplicationData = {
  status: "pendente",
  data_envio: "2026-11-17T14:20:00.000Z",
  ano_letivo: "2027",
  alunos: [
    { nome: "Ana Clara de Almeida", serie: "5º Ano" },
    { nome: "Pedro de Almeida", serie: "2º Ano" },
  ],
};

export const requestedDocuments: RequestedDocument[] = [
  {
    id: "req-2",
    label: "Extrato Bancário",
    motivo: "O extrato enviado é de 2025. Envie os extratos dos últimos três meses.",
    status: "aberta",
    resubmitted_at: null,
  },
  {
    id: "req-1",
    label: "RG da Mãe",
    motivo: "A foto do RG está ilegível. Envie uma foto nítida da frente e do verso.",
    status: "reenviada",
    resubmitted_at: "2026-11-11T12:12:00.000Z",
  },
];

export const clarificationQuestions: ClarificationQuestion[] = [
  {
    id: "cl-2",
    pergunta: "Há parcelas de celular de R$ 380 por mês. Quantos aparelhos estão sendo pagos e até quando?",
    resposta: null,
    status: "aberta",
    answered_at: null,
  },
  {
    id: "cl-1",
    pergunta:
      "O aluguel declarado é de R$ 2.800, mas os extratos mostram transferências de R$ 1.400 por mês ao proprietário. Explique a diferença ou corrija o valor.",
    resposta: "O aluguel é dividido com minha mãe, que mora conosco. Corrigi o valor para a nossa parte, R$ 1.400.",
    status: "respondida",
    answered_at: "2026-11-24T14:02:00.000Z",
  },
];
