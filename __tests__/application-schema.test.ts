import { describe, it, expect } from "vitest";
import {
  applicationSubmissionSchema,
  type ApplicationSubmission,
} from "@/lib/validations/application-schema";
import { ESCOLAS } from "@/lib/data/escolas";

function validApplication(): ApplicationSubmission {
  return {
    compromisso_contribuicao: true,
    ciencia_confidencialidade: true,
    escola: "Colégio São José",
    declaracao_vaga: ["drafts/acc-1/uuid1/declaracao_vaga/declaracao.pdf"],
    carta_recomendacao: ["drafts/acc-1/uuid1/carta_recomendacao/carta.pdf"],
    pai: {
      nome: "João da Silva",
      rg: "12.345.678-9",
      cpf: "529.982.247-25",
      profissao: "Engenheiro",
      documentos: ["drafts/acc-1/uuid1/rg_pai/rg.pdf"],
    },
    mae: {
      nome: "Maria da Silva",
      cpf: "111.444.777-35",
      profissao: "Professora",
      documentos: ["drafts/acc-1/uuid1/rg_mae/rg.pdf"],
    },
    certidao_casamento: ["drafts/acc-1/uuid1/certidao_casamento/cert.pdf"],
    endereco: "Rua das Flores, 123",
    cep: "13250-000",
    telefone: "(11) 99999-9999",
    email: "joao@email.com",
    comprovante_endereco: ["drafts/acc-1/uuid1/comprovante/comp.pdf"],
    outros_filhos: [
      { nome: "Pedro Silva", nascimento: "2015-03-20", estuda: "publica" },
    ],
    alunos: [
      {
        nome: "Ana Silva",
        cpf: "529.982.247-25",
        serie: "5º ano",
        mensalidade: 1200,
        documento_identidade: ["drafts/acc-1/uuid1/aluno_0_rg/rg.pdf"],
        certidao_nascimento: ["drafts/acc-1/uuid1/aluno_0_certidao/certidao.pdf"],
      },
    ],
    desconto_solicitado: 50,
    renda: { pai: 3000, mae: 2500, outros: 0, pessoas: 4 },
    extrato_ir: ["drafts/acc-1/uuid1/extrato_ir/ir.pdf"],
    despesas: {
      aluguel: 1200,
      servicos: 300,
      tv: 100,
      celular_plano: 80,
      celular_parcelas: 0,
      internet: 100,
    },
    extratos_bancarios: ["drafts/acc-1/uuid1/extrato_bancario/ext.pdf"],
    veiculos: [{ marca: "Fiat", modelo: "Uno", ano: "2015" }],
    colaboracao: {
      limpeza: { ativo: true, vezes_semana: 2 },
      mutirao: { ativo: false },
      arrecadacao: true,
      benfeitores: false,
    },
    indicacao_benfeitores: [
      { nome: "Carlos Souza", email: "carlos@email.com" },
    ],
  };
}

describe("applicationSubmissionSchema", () => {
  it("accepts valid complete application data", () => {
    const result = applicationSubmissionSchema.safeParse(validApplication());
    expect(result.success).toBe(true);
  });

  it("accepts each participating school and rejects any other", () => {
    for (const escola of ESCOLAS) {
      expect(applicationSubmissionSchema.safeParse({ ...validApplication(), escola }).success).toBe(true);
    }
    for (const escola of ["", "Escola Inventada"]) {
      const result = applicationSubmissionSchema.safeParse({ ...validApplication(), escola });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues.map((i) => i.path.join("."))).toContain("escola");
    }
  });

  it("rejects missing required fields (pai_nome, pai_cpf)", () => {
    const data = validApplication();
    data.pai.nome = "";
    data.pai.cpf = "";
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("pai.nome");
      expect(paths).toContain("pai.cpf");
    }
  });

  it("rejects invalid CPF (wrong check digits)", () => {
    const data = validApplication();
    data.pai.cpf = "529.982.247-26";
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const cpfIssue = result.error.issues.find(
        (i) => i.path.join(".") === "pai.cpf"
      );
      expect(cpfIssue).toBeDefined();
      expect(cpfIssue!.message).toBe("CPF inválido");
    }
  });

  it("rejects negative income values", () => {
    const data = validApplication();
    data.renda.pai = -500;
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it("rejects negative expense values", () => {
    const data = validApplication();
    data.despesas.aluguel = -100;
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it("rejects empty student array", () => {
    const data = validApplication();
    data.alunos = [];
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) =>
        i.path.join(".") === "alunos"
      );
      expect(issue).toBeDefined();
    }
  });

  it("rejects desconto_solicitado outside 0-100 range", () => {
    const over = validApplication();
    over.desconto_solicitado = 101;
    expect(applicationSubmissionSchema.safeParse(over).success).toBe(false);

    const under = validApplication();
    under.desconto_solicitado = -1;
    expect(applicationSubmissionSchema.safeParse(under).success).toBe(false);
  });

  it("requires every other child to say whether they study", () => {
    const data = validApplication();
    data.outros_filhos = [{ nome: "Pedro Silva", nascimento: "2015-03-20" } as never];
    expect(applicationSubmissionSchema.safeParse(data).success).toBe(false);
  });

  it("requires the tuition of a private school and the income of a working child", () => {
    const base = { nome: "Clara Silva", nascimento: "2004-01-01" };
    const parse = (child: Record<string, unknown>) =>
      applicationSubmissionSchema.safeParse({ ...validApplication(), outros_filhos: [{ ...base, ...child }] }).success;

    expect(parse({ estuda: "particular" })).toBe(false);
    expect(parse({ estuda: "particular", escola_mensalidade: 890 })).toBe(true);
    expect(parse({ estuda: "nao", trabalha: true })).toBe(false);
    expect(parse({ estuda: "nao", trabalha: true, renda_mensal: 2100, mora_com_familia: false })).toBe(true);
    expect(parse({ estuda: "faculdade" })).toBe(false);
  });

  it("rejects application missing mandatory documents", () => {
    const data = validApplication();
    delete (data as Record<string, unknown>).certidao_casamento;
    data.pai.profissao = undefined;
    data.mae.profissao = undefined;
    data.cep = undefined;
    data.email = undefined;
    data.outros_filhos = [];
    data.veiculos = [];
    data.indicacao_benfeitores = [];
    data.despesas = {};
    data.renda = { pessoas: 2 };
    const result = applicationSubmissionSchema.safeParse(data);
    expect(result.success).toBe(false);
  });

  it.each(["declaracao_vaga", "carta_recomendacao"])("accepts the application without the optional %s", (field) => {
    const data = validApplication() as Record<string, unknown>;
    data[field] = [];
    expect(applicationSubmissionSchema.safeParse(data).success).toBe(true);
    delete data[field];
    const parsed = applicationSubmissionSchema.safeParse(data);
    expect(parsed.success && (parsed.data as Record<string, unknown>)[field]).toEqual([]);
  });

  it.each([
    "certidao_casamento", "comprovante_endereco", "extrato_ir", "extratos_bancarios",
  ])("rejects each missing required document group: %s", (field) => {
    const data = validApplication() as Record<string, unknown>;
    data[field] = [];
    expect(applicationSubmissionSchema.safeParse(data).success).toBe(false);
  });

  it("requires both student identity and birth-certificate groups", () => {
    for (const field of ["documento_identidade", "certidao_nascimento"] as const) {
      const data = validApplication();
      data.alunos[0][field] = [];
      expect(applicationSubmissionSchema.safeParse(data).success).toBe(false);
    }
  });
});

it.each(["compromisso_contribuicao", "ciencia_confidencialidade"])("exige %s na submissão", (field) => {
  expect(applicationSubmissionSchema.safeParse({ ...validApplication(), [field]: false }).success).toBe(false);
  expect(applicationSubmissionSchema.safeParse({ ...validApplication(), [field]: undefined }).success).toBe(false);
});
