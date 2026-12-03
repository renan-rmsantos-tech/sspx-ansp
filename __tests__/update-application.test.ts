import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("SESSION_SECRET", "u".repeat(48));

vi.mock("@/lib/db", async () => ({
  db: (await import("./helpers/fake-db")).fakeDb,
}));

const { mockGetApplicant, mockMove, mockSize, mockRemove } = vi.hoisted(() => ({
  mockGetApplicant: vi.fn(),
  mockMove: vi.fn(),
  mockSize: vi.fn(),
  mockRemove: vi.fn(),
}));

vi.mock("@/lib/auth/applicant-session", () => ({ getApplicant: mockGetApplicant }));
vi.mock("@/lib/storage", async () => {
  const actual = await vi.importActual<typeof import("@/lib/storage")>("@/lib/storage");
  return { ...actual, getStorage: () => ({ move: mockMove, size: mockSize, remove: mockRemove }) };
});

import { updateApplication } from "@/app/form/_actions/form-actions";
import {
  applicationToFormData,
  formDataToSubmission,
  type EditableApplication,
} from "@/app/form/_components/form-types";
import {
  applications,
  benefactors,
  collaboration,
  documents,
  otherChildren,
  students,
  vehicles,
} from "@/lib/db/schema";
import { deleted, inserted, queryFor, resetFakeDb, setReturning, updated } from "./helpers/fake-db";

const STUDENT = "11111111-1111-4111-8111-111111111111";
const OTHER_STUDENT = "22222222-2222-4222-8222-222222222222";
const stored = (categoria: string, name: string, student_id: string | null = null) => ({
  categoria,
  student_id,
  storage_path: `applications/app-1/u-${name}/${categoria}/${name}.pdf`,
});

const STORED_DOCS = [
  stored("declaracao_vaga", "vaga"),
  stored("rg_pai", "rg-pai"),
  stored("rg_mae", "rg-mae"),
  stored("certidao_casamento", "certidao"),
  stored("comprovante_endereco", "comprovante"),
  stored("extrato_ir", "ir"),
  stored("extrato_bancario", "extrato"),
  stored("rg_aluno", "rg-ana", STUDENT),
  stored("certidao_nascimento", "nasc-ana", STUDENT),
];
const path = (name: string) => STORED_DOCS.find((doc) => doc.storage_path.includes(`/${name}.pdf`))!.storage_path;

function storedApplication(overrides: Record<string, unknown> = {}) {
  return {
    id: "app-1",
    status: "pendente",
    students: [{ id: STUDENT }],
    documents: STORED_DOCS,
    ...overrides,
  };
}

function editedInput() {
  return {
    compromisso_contribuicao: true as const,
    ciencia_confidencialidade: true as const,
    escola: "Colégio São José",
    declaracao_vaga: [path("vaga")],
    carta_recomendacao: [],
    pai: { nome: "João da Silva", rg: "12.345.678-9", cpf: "529.982.247-25", documentos: [path("rg-pai")] },
    mae: { nome: "Maria da Silva", cpf: "111.444.777-35", documentos: [path("rg-mae")] },
    certidao_casamento: [path("certidao")],
    endereco: "Rua das Flores, 123",
    telefone: "(11) 99999-9999",
    comprovante_endereco: [path("comprovante")],
    outros_filhos: [],
    alunos: [
      {
        id: STUDENT,
        nome: "Ana Silva",
        serie: "5º Ano",
        mensalidade: 1200,
        documento_identidade: [path("rg-ana")],
        certidao_nascimento: [path("nasc-ana")],
      },
    ],
    desconto_solicitado: 50,
    renda: { pai: 3000, mae: 2500, pessoas: 4 },
    extrato_ir: [path("ir")],
    despesas: { aluguel: 1450, internet: 99.9 },
    extratos_bancarios: [path("extrato")],
    veiculos: [],
    colaboracao: { arrecadacao: true },
    indicacao_benfeitores: [{ nome: "Carlos", email: "carlos@email.com" }],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetFakeDb();
  mockGetApplicant.mockResolvedValue({ id: "acc-1", email: "maria@example.com" });
  queryFor("applications").findFirst.mockResolvedValue(storedApplication());
  setReturning(applications, [{ id: "app-1" }]);
  setReturning(students, [{ id: "student-new" }]);
  mockMove.mockResolvedValue(undefined);
  mockSize.mockResolvedValue(2048);
  mockRemove.mockResolvedValue(undefined);
});

describe("updateApplication", () => {
  it("stores the family's financial notes trimmed, and null when left blank", async () => {
    await updateApplication({ ...editedInput(), observacoes_financeiras: "  Renda do pai varia todo mês.  " });
    expect(updated.find((row) => row.table === applications)?.values).toMatchObject({
      observacoes_financeiras: "Renda do pai varia todo mês.",
    });

    resetFakeDb();
    queryFor("applications").findFirst.mockResolvedValue(storedApplication());
    setReturning(applications, [{ id: "app-1" }]);
    await updateApplication({ ...editedInput(), observacoes_financeiras: "   " });
    expect(updated.find((row) => row.table === applications)?.values).toMatchObject({ observacoes_financeiras: null });
  });

  it("rejects financial notes longer than 1000 characters", async () => {
    const result = await updateApplication({ ...editedInput(), observacoes_financeiras: "a".repeat(1001) });
    expect(result.success).toBe(false);
    expect(updated.some((row) => row.table === applications)).toBe(false);
  });

  it("rewrites the pending application in place, expenses included, and records the family edit", async () => {
    const result = await updateApplication(editedInput());

    expect(result).toEqual({ success: true, id: "app-1" });
    expect(inserted.some((row) => row.table === applications)).toBe(false);
    expect(updated.find((row) => row.table === applications)?.values).toMatchObject({
      despesa_aluguel: 1450,
      despesa_internet: 99.9,
      despesa_tv: null,
      pai_cpf: "52998224725",
      atualizada_em: expect.any(String),
    });
    // O aluno mantém o id; o resto da família é regravado.
    expect(updated.find((row) => row.table === students)?.values).toMatchObject({ nome: "Ana Silva", mensalidade: 1200 });
    expect(inserted.some((row) => row.table === students)).toBe(false);
    for (const table of [otherChildren, vehicles, collaboration, benefactors]) {
      expect(deleted.some((row) => row.table === table)).toBe(true);
    }
    expect(inserted.find((row) => row.table === collaboration)?.values).toMatchObject({ arrecadacao: true });
    // Nenhum documento mudou.
    expect(deleted.some((row) => row.table === documents)).toBe(false);
    expect(inserted.some((row) => row.table === documents)).toBe(false);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("swaps a document: stores the new upload, deletes the removed one and its file", async () => {
    const input = editedInput();
    input.extratos_bancarios = ["drafts/acc-1/u9/extrato_bancario/novo.pdf"];

    const result = await updateApplication(input);

    expect(result.success).toBe(true);
    expect(deleted.some((row) => row.table === documents)).toBe(true);
    expect(inserted.find((row) => row.table === documents)?.values).toEqual([
      expect.objectContaining({
        application_id: "app-1",
        categoria: "extrato_bancario",
        storage_path: "applications/app-1/u9/extrato_bancario/novo.pdf",
        tamanho_bytes: 2048,
      }),
    ]);
    expect(mockMove).toHaveBeenCalledWith(
      "drafts/acc-1/u9/extrato_bancario/novo.pdf",
      "applications/app-1/u9/extrato_bancario/novo.pdf"
    );
    expect(mockRemove).toHaveBeenCalledWith(path("extrato"));
  });

  it("adds a new student with its documents and drops a removed one", async () => {
    queryFor("applications").findFirst.mockResolvedValue(
      storedApplication({ students: [{ id: STUDENT }, { id: OTHER_STUDENT }] })
    );
    const input = editedInput();
    input.alunos.push({
      nome: "Pedro Silva",
      serie: "Jardim II",
      mensalidade: 900,
      documento_identidade: ["drafts/acc-1/u5/rg_aluno_1/rg.pdf"],
      certidao_nascimento: ["drafts/acc-1/u6/certidao_nascimento_1/nasc.pdf"],
    } as (typeof input.alunos)[number]);

    const result = await updateApplication(input);

    expect(result.success).toBe(true);
    expect(deleted.filter((row) => row.table === students)).toHaveLength(1);
    expect(inserted.find((row) => row.table === students)?.values).toMatchObject({ application_id: "app-1", nome: "Pedro Silva" });
    expect(inserted.find((row) => row.table === documents)?.values).toEqual([
      expect.objectContaining({ categoria: "rg_aluno", student_id: "student-new" }),
      expect.objectContaining({ categoria: "certidao_nascimento", student_id: "student-new" }),
    ]);
  });

  it("refuses once the application has been decided", async () => {
    queryFor("applications").findFirst.mockResolvedValue(storedApplication({ status: "aprovada" }));

    const result = await updateApplication(editedInput());

    expect(result).toEqual({
      success: false,
      errors: { _form: ["Sua solicitação já foi analisada e não pode mais ser alterada."] },
    });
    expect(updated).toHaveLength(0);
  });

  it("does nothing when the decision lands while the family is saving", async () => {
    setReturning(applications, []);

    const result = await updateApplication(editedInput());

    expect(result.success).toBe(false);
    expect(result.errors?._form?.[0]).toMatch(/já foi analisada/);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("requires a logged-in applicant", async () => {
    mockGetApplicant.mockResolvedValue(null);
    const result = await updateApplication(editedInput());
    expect(result.success).toBe(false);
    expect(updated).toHaveLength(0);
  });

  it("rejects a stored document moved to another field", async () => {
    const input = editedInput();
    // Troca o extrato do IR com o extrato bancário: nenhum caminho repete.
    input.extrato_ir = [path("extrato")];
    input.extratos_bancarios = [path("ir")];

    const result = await updateApplication(input);

    expect(result.errors?._form?.[0]).toMatch(/não correspondem/);
    expect(updated).toHaveLength(0);
  });

  it("rejects files of another application and students it does not own", async () => {
    const foreign = editedInput();
    foreign.extrato_ir = ["applications/app-2/u1/extrato_ir/ir.pdf"];
    expect((await updateApplication(foreign)).errors?._form?.[0]).toMatch(/não correspondem/);

    const otherStudent = editedInput();
    otherStudent.alunos[0].id = OTHER_STUDENT;
    expect((await updateApplication(otherStudent)).errors?._form?.[0]).toMatch(/alunos da solicitação mudaram/);

    expect(updated).toHaveLength(0);
  });
});

describe("applicationToFormData", () => {
  const application: EditableApplication = {
    escola: "Colégio São José",
    pai_nome: "João",
    pai_rg: "12.345.678-9",
    pai_cpf: "52998224725",
    pai_profissao: null,
    mae_nome: "Maria",
    mae_cpf: "11144477735",
    mae_profissao: "Professora",
    endereco: "Rua A, 1",
    cep: null,
    telefone: "11 99999-9999",
    email: "maria@example.com",
    renda_pai: 3000,
    renda_mae: null,
    renda_outros: null,
    pessoas_domicilio: 4,
    despesa_aluguel: 1450.5,
    despesa_servicos: null,
    despesa_tv: null,
    despesa_celular_plano: null,
    despesa_celular_parcelas: null,
    despesa_internet: 99.9,
    observacoes_financeiras: null,
    desconto_solicitado: 12.5,
    students: [{ id: STUDENT, nome: "Ana", cpf: null, serie: "5º Ano", mensalidade: 1200 }],
    other_children: [
      {
        nome: "Rafael",
        cpf: "52998224725",
        nascimento: "2004-02-28",
        estuda: "particular",
        escola_nome: "Faculdade",
        escola_mensalidade: 890,
        trabalha: true,
        renda_mensal: 2100,
        mora_com_familia: false,
      },
    ],
    vehicles: [{ marca: "Fiat", modelo: "Uno", ano: "2009" }],
    collaboration: null,
    benefactors: [{ nome: "Carlos", email: "carlos@email.com" }],
    documents: [
      { ...stored("extrato_bancario", "extrato"), nome_arquivo: "extrato.pdf" },
      { ...stored("rg_aluno", "rg-ana", STUDENT), nome_arquivo: "rg-ana.pdf" },
    ],
  };

  it("fills the form with the stored values, documents and student ids", () => {
    const data = applicationToFormData(application);

    expect(data).toMatchObject({
      despesa_aluguel: "1450,50",
      despesa_internet: "99,90",
      despesa_servicos: "",
      desconto_solicitado: "12,5",
      pessoas_domicilio: "4",
      extratos_bancarios: [{ name: "extrato.pdf", path: path("extrato") }],
      alunos: [{ id: STUDENT, mensalidade: "1200,00", docRg: [{ path: path("rg-ana") }], docCertidao: [] }],
      outros_filhos: [{ estuda: "particular", escola_mensalidade: "890,00", trabalha: "sim", mora_com_familia: "nao" }],
    });
    expect(data.indicacao_benfeitores).toHaveLength(10);
    expect(data.indicacao_benfeitores[0]).toEqual({ nome: "Carlos", email: "carlos@email.com" });
    expect(data.observacoes_financeiras).toBe("");
  });

  it("round-trips the financial notes between the stored application and the payload", () => {
    const data = applicationToFormData({ ...application, observacoes_financeiras: "Renda variável." });
    expect(data.observacoes_financeiras).toBe("Renda variável.");

    const terms = { compromisso_contribuicao: true, ciencia_confidencialidade: true } as const;
    expect(formDataToSubmission({ ...data, observacoes_financeiras: "  Renda variável.  " }, terms).observacoes_financeiras).toBe(
      "Renda variável."
    );
    expect(formDataToSubmission({ ...data, observacoes_financeiras: "   " }, terms).observacoes_financeiras).toBeUndefined();
  });
});
