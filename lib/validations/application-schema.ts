import { z } from "zod";
import { isValidCPF } from "./cpf";
import { isEscola } from "@/lib/data/escolas";

const cpfSchema = z
  .string()
  .min(1, "CPF é obrigatório")
  .refine((val) => isValidCPF(val), { message: "CPF inválido" });

const optionalCpfSchema = z
  .string()
  .optional()
  .refine((val) => !val || isValidCPF(val), { message: "CPF inválido" });

const nonNegativeNumber = z.number().min(0, "Valor não pode ser negativo");

const optionalNonNegative = nonNegativeNumber.optional();

export const FINANCIAL_NOTES_MAX = 1000;

// Só aceita caminhos gerados por `createApplicantUploadUrl`
// (drafts/{conta}/{uuid}/...); `submitApplication` ainda confere que a pasta é
// da conta logada. Uma submissão não pode referenciar outros namespaces.
const uploadedPath = z
  .string()
  .min(1)
  .refine((p) => p.startsWith("drafts/") && !p.includes(".."), {
    message: "Caminho de arquivo inválido",
  });

// Na edição, os arquivos já guardados continuam em applications/{id}/...;
// `updateApplication` confere que cada um é documento da própria solicitação.
const editablePath = z
  .string()
  .min(1)
  .refine((p) => (p.startsWith("drafts/") || p.startsWith("applications/")) && !p.includes(".."), {
    message: "Caminho de arquivo inválido",
  });

const otherChildSchema = z
  .object({
    nome: z.string().min(1, "Nome é obrigatório"),
    cpf: optionalCpfSchema,
    nascimento: z.string().min(1, "Data de nascimento é obrigatória"),
    estuda: z.enum(["nao", "publica", "particular"], {
      error: "Informe se o filho estuda",
    }),
    escola_nome: z.string().optional(),
    escola_mensalidade: optionalNonNegative,
    trabalha: z.boolean().optional(),
    renda_mensal: optionalNonNegative,
    mora_com_familia: z.boolean().optional(),
  })
  .superRefine((child, ctx) => {
    if (child.estuda === "particular" && child.escola_mensalidade === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["escola_mensalidade"],
        message: "Informe a mensalidade da escola",
      });
    }
    if (child.trabalha && child.renda_mensal === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["renda_mensal"],
        message: "Informe a renda mensal",
      });
    }
  });

const vehicleSchema = z.object({
  marca: z.string().min(1, "Marca é obrigatória"),
  modelo: z.string().min(1, "Modelo é obrigatório"),
  ano: z.string().min(1, "Ano é obrigatório"),
});

const benefactorSchema = z.object({
  nome: z.string().min(1, "Nome é obrigatório"),
  email: z.string().email("Email inválido"),
});

const collaborationSchema = z.object({
  limpeza: z
    .object({
      ativo: z.boolean(),
      vezes_semana: z.number().int().positive().optional(),
    })
    .optional(),
  mutirao: z
    .object({
      ativo: z.boolean(),
      sabados: z.number().int().positive().optional(),
    })
    .optional(),
  arrecadacao: z.boolean().optional(),
  benfeitores: z.boolean().optional(),
  outros: z.string().optional(),
});

const studentDataSchema = z.object({
  nome: z.string().min(1, "Nome do aluno é obrigatório"),
  cpf: optionalCpfSchema,
  serie: z.string().min(1, "Série é obrigatória"),
  mensalidade: nonNegativeNumber,
});

const fatherDataSchema = z.object({
  nome: z.string().min(1, "Nome do pai é obrigatório"),
  rg: z.string().min(1, "RG do pai é obrigatório"),
  cpf: cpfSchema,
  profissao: z.string().optional(),
});

const motherDataSchema = z.object({
  nome: z.string().min(1, "Nome da mãe é obrigatório"),
  cpf: cpfSchema,
  profissao: z.string().optional(),
});

function buildApplicationSchema(path: typeof uploadedPath) {
  const requiredFileArray = z.array(path).min(1, "Envie pelo menos um arquivo");
  /** Documento que a família pode enviar ou não. */
  const optionalFileArray = z.array(path).default([]);

  const studentSchema = studentDataSchema.extend({
    /** Aluno já gravado, na edição; ausente num aluno novo. */
    id: z.string().uuid().optional(),
    documento_identidade: requiredFileArray,
    certidao_nascimento: requiredFileArray,
  });

  return z.object({
    compromisso_contribuicao: z.literal(true, { message: "Aceite o compromisso de contribuição." }),
    ciencia_confidencialidade: z.literal(true, { message: "Confirme a ciência sobre o sigilo dos documentos." }),
    escola: z.string().refine((value): boolean => isEscola(value), { message: "Selecione uma das escolas participantes" }),
    declaracao_vaga: optionalFileArray,
    carta_recomendacao: optionalFileArray,

    pai: fatherDataSchema.extend({ documentos: requiredFileArray }),

    mae: motherDataSchema.extend({ documentos: requiredFileArray }),

    certidao_casamento: requiredFileArray,
    endereco: z.string().min(1, "Endereço é obrigatório"),
    cep: z.string().optional(),
    telefone: z.string().min(1, "Telefone é obrigatório"),
    email: z.string().email("Email inválido").optional().or(z.literal("")),
    comprovante_endereco: requiredFileArray,

    outros_filhos: z.array(otherChildSchema).default([]),

    alunos: z
      .array(studentSchema)
      .min(1, "É necessário informar pelo menos um aluno"),

    desconto_solicitado: z
      .number()
      .min(0, "Desconto não pode ser negativo")
      .max(100, "Desconto não pode exceder 100%"),

    renda: z.object({
      pai: optionalNonNegative,
      mae: optionalNonNegative,
      outros: optionalNonNegative,
      pessoas: z.number().int().positive("Número de pessoas deve ser positivo"),
    }),

    extrato_ir: requiredFileArray,

    despesas: z.object({
      aluguel: optionalNonNegative,
      servicos: optionalNonNegative,
      tv: optionalNonNegative,
      celular_plano: optionalNonNegative,
      celular_parcelas: optionalNonNegative,
      internet: optionalNonNegative,
    }),

    observacoes_financeiras: z
      .string()
      .trim()
      .max(FINANCIAL_NOTES_MAX, `Use no máximo ${FINANCIAL_NOTES_MAX} caracteres.`)
      .optional(),

    extratos_bancarios: requiredFileArray,

    veiculos: z.array(vehicleSchema).default([]),

    colaboracao: collaborationSchema,

    indicacao_benfeitores: z.array(benefactorSchema).default([]),
  });
}

export const applicationSubmissionSchema = buildApplicationSchema(uploadedPath);

/** A mesma solicitação, editada pela família depois do envio. */
export const applicationUpdateSchema = buildApplicationSchema(editablePath);

/**
 * Edição pela administração: os mesmos dados, sem documentos nem termos (a
 * equipe pede documentos à família, não os troca) e com os alunos já gravados.
 */
export const applicationStaffUpdateSchema = applicationUpdateSchema
  .omit({
    compromisso_contribuicao: true,
    ciencia_confidencialidade: true,
    declaracao_vaga: true,
    carta_recomendacao: true,
    certidao_casamento: true,
    comprovante_endereco: true,
    extrato_ir: true,
    extratos_bancarios: true,
  })
  .extend({
    pai: fatherDataSchema,
    mae: motherDataSchema,
    alunos: z
      .array(studentDataSchema.extend({ id: z.string().uuid() }))
      .min(1, "É necessário informar pelo menos um aluno"),
  });

export type ApplicationStaffUpdate = z.infer<typeof applicationStaffUpdateSchema>;

export type ApplicationSubmission = z.infer<
  typeof applicationSubmissionSchema
>;
