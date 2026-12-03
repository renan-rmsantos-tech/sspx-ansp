import type { UploadedFile } from "./file-upload";
import { IDADE_MORADIA, IDADE_TRABALHO, idadeEm, type SituacaoEstudo } from "@/lib/data/outros-filhos";
import type { ApplicationSubmission } from "@/lib/validations/application-schema";

export interface OtherChild {
  nome: string;
  cpf: string;
  nascimento: string;
  /** "" enquanto a família não responde. */
  estuda: "" | SituacaoEstudo;
  escola_nome: string;
  escola_mensalidade: string;
  /** Perguntado a partir de IDADE_TRABALHO. */
  trabalha: "" | "sim" | "nao";
  renda_mensal: string;
  /** Perguntado a partir de IDADE_MORADIA. */
  mora_com_familia: "" | "sim" | "nao";
}

export const EMPTY_OTHER_CHILD: OtherChild = {
  nome: "",
  cpf: "",
  nascimento: "",
  estuda: "",
  escola_nome: "",
  escola_mensalidade: "",
  trabalha: "",
  renda_mensal: "",
  mora_com_familia: "",
};

export interface Student {
  /** Aluno já gravado, quando a família edita a solicitação enviada. */
  id?: string;
  nome: string;
  cpf: string;
  serie: string;
  mensalidade: string;
  docRg: UploadedFile[];
  docCertidao: UploadedFile[];
}

export interface Vehicle {
  marca: string;
  modelo: string;
  ano: string;
}

export interface Benefactor {
  nome: string;
  email: string;
}

export interface Collaboration {
  limpeza: boolean;
  limpeza_vezes_semana: string;
  mutirao: boolean;
  mutirao_sabados: string;
  arrecadacao: boolean;
  benfeitores: boolean;
  outros: string;
}

export interface FormData {
  escola: string;
  declaracao_vaga: UploadedFile[];
  carta_recomendacao: UploadedFile[];
  pai_nome: string;
  pai_rg: string;
  pai_cpf: string;
  pai_profissao: string;
  doc_pai: UploadedFile[];
  mae_nome: string;
  mae_cpf: string;
  mae_profissao: string;
  doc_mae: UploadedFile[];
  certidao_casamento: UploadedFile[];
  endereco: string;
  cep: string;
  telefone: string;
  email: string;
  comprovante_endereco: UploadedFile[];
  outros_filhos: OtherChild[];
  alunos: Student[];
  desconto_solicitado: string;
  renda_pai: string;
  renda_mae: string;
  renda_outros: string;
  pessoas_domicilio: string;
  extrato_ir: UploadedFile[];
  despesa_aluguel: string;
  despesa_servicos: string;
  despesa_tv: string;
  despesa_celular_plano: string;
  despesa_celular_parcelas: string;
  despesa_internet: string;
  observacoes_financeiras: string;
  extratos_bancarios: UploadedFile[];
  veiculos: Vehicle[];
  colaboracao: Collaboration;
  indicacao_benfeitores: Benefactor[];
}

export const INITIAL_FORM_DATA: FormData = {
  // A família escolhe uma das escolas de ESCOLAS (lib/data/escolas.ts).
  escola: "",
  declaracao_vaga: [],
  carta_recomendacao: [],
  pai_nome: "",
  pai_rg: "",
  pai_cpf: "",
  pai_profissao: "",
  doc_pai: [],
  mae_nome: "",
  mae_cpf: "",
  mae_profissao: "",
  doc_mae: [],
  certidao_casamento: [],
  endereco: "",
  cep: "",
  telefone: "",
  email: "",
  comprovante_endereco: [],
  outros_filhos: [],
  alunos: [
    {
      nome: "",
      cpf: "",
      serie: "",
      mensalidade: "",
      docRg: [],
      docCertidao: [],
    },
  ],
  desconto_solicitado: "0",
  renda_pai: "",
  renda_mae: "",
  renda_outros: "",
  pessoas_domicilio: "",
  extrato_ir: [],
  despesa_aluguel: "",
  despesa_servicos: "",
  despesa_tv: "",
  despesa_celular_plano: "",
  despesa_celular_parcelas: "",
  despesa_internet: "",
  observacoes_financeiras: "",
  extratos_bancarios: [],
  veiculos: [],
  colaboracao: {
    limpeza: false,
    limpeza_vezes_semana: "",
    mutirao: false,
    mutirao_sabados: "",
    arrecadacao: false,
    benfeitores: false,
    outros: "",
  },
  indicacao_benfeitores: Array.from({ length: 10 }, () => ({
    nome: "",
    email: "",
  })),
};

export const SERIES_OPTIONS = [
  "Maternal",
  "Jardim I",
  "Jardim II",
  "Jardim III",
  "1º Ano",
  "2º Ano",
  "3º Ano",
  "4º Ano",
  "5º Ano",
  "6º Ano",
  "7º Ano",
  "8º Ano",
  "9º Ano",
  "1º EM",
  "2º EM",
  "3º EM",
];

// Aceita os formatos comuns em pt-BR: "1.234,56", "1234,56", "1234.56".
// O último separador (vírgula ou ponto) é tratado como decimal; os demais são
// separadores de milhar e são descartados.
export function parseMoney(value: string): number {
  if (!value) return 0;

  const cleaned = value.replace(/[^\d,.-]/g, "");
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const decimalIndex = Math.max(lastComma, lastDot);

  // Sem separador, ou um "." seguido de exatamente 3 dígitos no fim ("1.500"):
  // em pt-BR isso é milhar, não decimal.
  const isThousandsDot =
    decimalIndex === lastDot &&
    lastComma === -1 &&
    cleaned.length - lastDot === 4;

  if (decimalIndex === -1 || isThousandsDot) {
    return parseFloat(cleaned.replace(/[.,]/g, "")) || 0;
  }

  const integerPart = cleaned.slice(0, decimalIndex).replace(/[.,]/g, "");
  const decimalPart = cleaned.slice(decimalIndex + 1);

  return parseFloat(`${integerPart}.${decimalPart}`) || 0;
}

export function formatMoney(value: number): string {
  return `R$ ${value.toFixed(2).replace(".", ",")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Rascunho salvo → dados do formulário. Parte do formulário vazio e só aceita
 * campos conhecidos com o mesmo tipo, para um rascunho antigo ou incompleto
 * nunca quebrar a tela. Uploads que não terminaram são descartados.
 */
export function restoreDraft(draft: unknown, fallbackEmail = ""): FormData {
  const restored: FormData = { ...INITIAL_FORM_DATA, email: fallbackEmail };
  if (!isRecord(draft)) return restored;
  const target = restored as unknown as Record<string, unknown>;
  const initial = INITIAL_FORM_DATA as unknown as Record<string, unknown>;
  for (const key of Object.keys(initial)) {
    const value = draft[key];
    const base = initial[key];
    if (value === undefined) continue;
    if (Array.isArray(base) ? Array.isArray(value) : typeof value === typeof base && (typeof base !== "object" || isRecord(value))) {
      target[key] = isRecord(base) ? { ...base, ...(value as object) } : value;
    }
  }
  const files = (list: unknown): UploadedFile[] =>
    Array.isArray(list)
      ? list.filter((f): f is UploadedFile => isRecord(f) && typeof f.path === "string" && Boolean(f.path) && typeof f.name === "string" && !f.uploading && !f.error)
      : [];
  for (const key of ["declaracao_vaga", "carta_recomendacao", "doc_pai", "doc_mae", "certidao_casamento", "comprovante_endereco", "extrato_ir", "extratos_bancarios"] as const) {
    restored[key] = files(restored[key]);
  }
  restored.alunos = (restored.alunos as unknown[]).filter(isRecord).map((a) => ({
    ...INITIAL_FORM_DATA.alunos[0],
    ...(a as unknown as Student),
    docRg: files(a.docRg),
    docCertidao: files(a.docCertidao),
  }));
  if (restored.alunos.length === 0) restored.alunos = [...INITIAL_FORM_DATA.alunos];
  // Rascunhos de antes das perguntas sobre estudo e renda não têm esses campos.
  restored.outros_filhos = (restored.outros_filhos as unknown[])
    .filter(isRecord)
    .map((c) => ({ ...EMPTY_OTHER_CHILD, ...(c as Partial<OtherChild>) }));
  if (!restored.email) restored.email = fallbackEmail;
  return restored;
}

/** Dados do formulário prontos para salvar como rascunho (sem uploads em andamento). */
export function draftSnapshot(data: FormData): FormData {
  const done = (list: UploadedFile[]) =>
    list.filter((f) => f.path && !f.uploading && !f.error).map(({ id, name, path }) => ({ id, name, path }));
  return {
    ...data,
    declaracao_vaga: done(data.declaracao_vaga),
    carta_recomendacao: done(data.carta_recomendacao),
    doc_pai: done(data.doc_pai),
    doc_mae: done(data.doc_mae),
    certidao_casamento: done(data.certidao_casamento),
    comprovante_endereco: done(data.comprovante_endereco),
    extrato_ir: done(data.extrato_ir),
    extratos_bancarios: done(data.extratos_bancarios),
    alunos: data.alunos.map((a) => ({ ...a, docRg: done(a.docRg), docCertidao: done(a.docCertidao) })),
  };
}

/** Solicitação gravada, com o que o formulário de edição precisa. */
export interface EditableApplication {
  escola: string;
  pai_nome: string;
  pai_rg: string;
  pai_cpf: string;
  pai_profissao: string | null;
  mae_nome: string;
  mae_cpf: string;
  mae_profissao: string | null;
  endereco: string;
  cep: string | null;
  telefone: string;
  email: string | null;
  renda_pai: number | null;
  renda_mae: number | null;
  renda_outros: number | null;
  pessoas_domicilio: number;
  despesa_aluguel: number | null;
  despesa_servicos: number | null;
  despesa_tv: number | null;
  despesa_celular_plano: number | null;
  despesa_celular_parcelas: number | null;
  despesa_internet: number | null;
  observacoes_financeiras: string | null;
  desconto_solicitado: number;
  students: Array<{ id: string; nome: string; cpf: string | null; serie: string; mensalidade: number }>;
  other_children: Array<{
    nome: string;
    cpf: string | null;
    nascimento: string;
    estuda: string | null;
    escola_nome: string | null;
    escola_mensalidade: number | null;
    trabalha: boolean | null;
    renda_mensal: number | null;
    mora_com_familia: boolean | null;
  }>;
  vehicles: Array<{ marca: string; modelo: string; ano: string }>;
  collaboration: {
    limpeza: boolean;
    limpeza_vezes_semana: number | null;
    mutirao: boolean;
    mutirao_sabados: number | null;
    arrecadacao: boolean;
    buscar_benfeitores: boolean;
    outros: string | null;
  } | null;
  benefactors: Array<{ nome: string; email: string | null }>;
  /** Documentos originais (sem os reenviados para pendências). */
  documents: Array<{ categoria: string; student_id: string | null; storage_path: string; nome_arquivo: string }>;
}

function moneyText(value: number | null | undefined): string {
  return value == null ? "" : value.toFixed(2).replace(".", ",");
}

function yesNo(value: boolean | null | undefined): "" | "sim" | "nao" {
  return value == null ? "" : value ? "sim" : "nao";
}

/** Solicitação gravada → dados do formulário, para a família editar. */
export function applicationToFormData(app: EditableApplication): FormData {
  const files = (categoria: string, studentId: string | null = null): UploadedFile[] =>
    app.documents
      .filter((doc) => doc.categoria === categoria && (studentId === null || doc.student_id === studentId))
      .map((doc) => ({ id: doc.storage_path, name: doc.nome_arquivo, path: doc.storage_path }));
  const benefactors = app.benefactors.map((b) => ({ nome: b.nome, email: b.email ?? "" }));
  const collaboration = app.collaboration;

  return {
    escola: app.escola,
    declaracao_vaga: files("declaracao_vaga"),
    carta_recomendacao: files("carta_recomendacao"),
    pai_nome: app.pai_nome,
    pai_rg: app.pai_rg,
    pai_cpf: app.pai_cpf,
    pai_profissao: app.pai_profissao ?? "",
    doc_pai: files("rg_pai"),
    mae_nome: app.mae_nome,
    mae_cpf: app.mae_cpf,
    mae_profissao: app.mae_profissao ?? "",
    doc_mae: files("rg_mae"),
    certidao_casamento: files("certidao_casamento"),
    endereco: app.endereco,
    cep: app.cep ?? "",
    telefone: app.telefone,
    email: app.email ?? "",
    comprovante_endereco: files("comprovante_endereco"),
    outros_filhos: app.other_children.map((c) => ({
      nome: c.nome,
      cpf: c.cpf ?? "",
      nascimento: c.nascimento,
      estuda: c.estuda === "nao" || c.estuda === "publica" || c.estuda === "particular" ? c.estuda : "",
      escola_nome: c.escola_nome ?? "",
      escola_mensalidade: moneyText(c.escola_mensalidade),
      trabalha: yesNo(c.trabalha),
      renda_mensal: moneyText(c.renda_mensal),
      mora_com_familia: yesNo(c.mora_com_familia),
    })),
    alunos: app.students.map((s) => ({
      id: s.id,
      nome: s.nome,
      cpf: s.cpf ?? "",
      serie: s.serie,
      mensalidade: moneyText(s.mensalidade),
      docRg: files("rg_aluno", s.id),
      docCertidao: files("certidao_nascimento", s.id),
    })),
    desconto_solicitado: String(app.desconto_solicitado).replace(".", ","),
    renda_pai: moneyText(app.renda_pai),
    renda_mae: moneyText(app.renda_mae),
    renda_outros: moneyText(app.renda_outros),
    pessoas_domicilio: String(app.pessoas_domicilio),
    extrato_ir: files("extrato_ir"),
    despesa_aluguel: moneyText(app.despesa_aluguel),
    despesa_servicos: moneyText(app.despesa_servicos),
    despesa_tv: moneyText(app.despesa_tv),
    despesa_celular_plano: moneyText(app.despesa_celular_plano),
    despesa_celular_parcelas: moneyText(app.despesa_celular_parcelas),
    despesa_internet: moneyText(app.despesa_internet),
    observacoes_financeiras: app.observacoes_financeiras ?? "",
    extratos_bancarios: files("extrato_bancario"),
    veiculos: app.vehicles.map((v) => ({ marca: v.marca, modelo: v.modelo, ano: v.ano })),
    colaboracao: {
      limpeza: collaboration?.limpeza ?? false,
      limpeza_vezes_semana: collaboration?.limpeza_vezes_semana?.toString() ?? "",
      mutirao: collaboration?.mutirao ?? false,
      mutirao_sabados: collaboration?.mutirao_sabados?.toString() ?? "",
      arrecadacao: collaboration?.arrecadacao ?? false,
      benfeitores: collaboration?.buscar_benfeitores ?? false,
      outros: collaboration?.outros ?? "",
    },
    // O formulário sempre mostra as 10 indicações.
    indicacao_benfeitores: [
      ...benefactors,
      ...Array.from({ length: Math.max(0, 10 - benefactors.length) }, () => ({ nome: "", email: "" })),
    ],
  };
}

/**
 * Dados do formulário → payload das actions de gravação. Só envia arquivos
 * já enviados e as respostas que o formulário mostra para a idade de cada
 * filho. A edição pela administração usa o mesmo payload, sem os documentos.
 */
export function formDataToSubmission(
  formData: FormData,
  terms: Pick<ApplicationSubmission, "compromisso_contribuicao" | "ciencia_confidencialidade">
): ApplicationSubmission {
  return {
    ...terms,
    escola: formData.escola,
    declaracao_vaga: formData.declaracao_vaga
      .filter((f) => f.path)
      .map((f) => f.path),
    carta_recomendacao: formData.carta_recomendacao
      .filter((f) => f.path)
      .map((f) => f.path),
    pai: {
      nome: formData.pai_nome,
      rg: formData.pai_rg,
      cpf: formData.pai_cpf,
      profissao: formData.pai_profissao || undefined,
      documentos: formData.doc_pai.filter((f) => f.path).map((f) => f.path),
    },
    mae: {
      nome: formData.mae_nome,
      cpf: formData.mae_cpf,
      profissao: formData.mae_profissao || undefined,
      documentos: formData.doc_mae.filter((f) => f.path).map((f) => f.path),
    },
    certidao_casamento: formData.certidao_casamento
      .filter((f) => f.path)
      .map((f) => f.path),
    endereco: formData.endereco,
    cep: formData.cep || undefined,
    telefone: formData.telefone,
    email: formData.email || undefined,
    comprovante_endereco: formData.comprovante_endereco
      .filter((f) => f.path)
      .map((f) => f.path),
    outros_filhos: formData.outros_filhos
      .filter((c) => c.nome.trim())
      .map((c) => {
        // Só envia as respostas que o formulário mostra para a idade atual.
        const idade = idadeEm(c.nascimento) ?? 0;
        const perguntaTrabalho = idade >= IDADE_TRABALHO && c.trabalha !== "";
        return {
          nome: c.nome,
          cpf: c.cpf || undefined,
          nascimento: c.nascimento,
          estuda: c.estuda as SituacaoEstudo,
          escola_nome: c.estuda !== "nao" ? c.escola_nome.trim() || undefined : undefined,
          escola_mensalidade:
            c.estuda === "particular" ? parseMoney(c.escola_mensalidade) : undefined,
          trabalha: perguntaTrabalho ? c.trabalha === "sim" : undefined,
          renda_mensal:
            perguntaTrabalho && c.trabalha === "sim" ? parseMoney(c.renda_mensal) : undefined,
          mora_com_familia:
            idade >= IDADE_MORADIA && c.mora_com_familia !== ""
              ? c.mora_com_familia === "sim"
              : undefined,
        };
      }),
    alunos: formData.alunos.map((a) => ({
      id: a.id,
      nome: a.nome,
      cpf: a.cpf || undefined,
      serie: a.serie,
      mensalidade: parseMoney(a.mensalidade),
      documento_identidade: a.docRg.filter((f) => f.path && !f.error && !f.uploading).map((f) => f.path),
      certidao_nascimento: a.docCertidao.filter((f) => f.path && !f.error && !f.uploading).map((f) => f.path),
    })),
    desconto_solicitado: parseMoney(formData.desconto_solicitado),
    renda: {
      pai: parseMoney(formData.renda_pai) || undefined,
      mae: parseMoney(formData.renda_mae) || undefined,
      outros: parseMoney(formData.renda_outros) || undefined,
      pessoas: Number(formData.pessoas_domicilio) || 1,
    },
    extrato_ir: formData.extrato_ir
      .filter((f) => f.path)
      .map((f) => f.path),
    despesas: {
      aluguel: parseMoney(formData.despesa_aluguel) || undefined,
      servicos: parseMoney(formData.despesa_servicos) || undefined,
      tv: parseMoney(formData.despesa_tv) || undefined,
      celular_plano: parseMoney(formData.despesa_celular_plano) || undefined,
      celular_parcelas:
        parseMoney(formData.despesa_celular_parcelas) || undefined,
      internet: parseMoney(formData.despesa_internet) || undefined,
    },
    observacoes_financeiras: formData.observacoes_financeiras.trim() || undefined,
    extratos_bancarios: formData.extratos_bancarios
      .filter((f) => f.path)
      .map((f) => f.path),
    veiculos: formData.veiculos.filter((v) => v.marca.trim()),
    colaboracao: {
      limpeza: formData.colaboracao.limpeza
        ? {
            ativo: true,
            vezes_semana: Number(formData.colaboracao.limpeza_vezes_semana) || undefined,
          }
        : undefined,
      mutirao: formData.colaboracao.mutirao
        ? {
            ativo: true,
            sabados: Number(formData.colaboracao.mutirao_sabados) || undefined,
          }
        : undefined,
      arrecadacao: formData.colaboracao.arrecadacao || undefined,
      benfeitores: formData.colaboracao.benfeitores || undefined,
      outros: formData.colaboracao.outros || undefined,
    },
    indicacao_benfeitores: formData.indicacao_benfeitores.filter(
      (b) => b.nome.trim()
    ),
  };
}
