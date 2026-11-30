import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("SESSION_SECRET", "e".repeat(48));

vi.mock("@/lib/db", async () => ({
  db: (await import("./helpers/fake-db")).fakeDb,
}));

const { mockRequireCapability } = vi.hoisted(() => ({ mockRequireCapability: vi.fn() }));
vi.mock("@/lib/auth/authorization", () => ({ requireCapability: mockRequireCapability }));

import { updateApplicationData } from "@/app/admin/_actions/application-edit-actions";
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

const ANA = "11111111-1111-4111-8111-111111111111";
const PEDRO = "22222222-2222-4222-8222-222222222222";

function input() {
  return {
    escola: "Colégio São José",
    pai: { nome: "João da Silva", rg: "12.345.678-9", cpf: "529.982.247-25" },
    mae: { nome: "Maria da Silva", cpf: "111.444.777-35" },
    endereco: "Rua das Flores, 123",
    telefone: "(11) 99999-9999",
    outros_filhos: [],
    alunos: [{ id: ANA, nome: "Ana Silva", serie: "5º Ano", mensalidade: 1200 }],
    desconto_solicitado: 40,
    renda: { pai: 3000, pessoas: 4 },
    despesas: { aluguel: 1400 },
    veiculos: [{ marca: "Fiat", modelo: "Uno", ano: "2009" }],
    colaboracao: { arrecadacao: true },
    indicacao_benfeitores: [],
    // Documentos enviados por engano são ignorados: a equipe não os altera.
    extratos_bancarios: ["drafts/acc-1/u1/extrato_bancario/x.pdf"],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetFakeDb();
  mockRequireCapability.mockResolvedValue({ id: "admin-1", email: "a@x.com", role: "admin", ativo: true });
  queryFor("applications").findFirst.mockResolvedValue({ id: "app-1", status: "pendente", students: [{ id: ANA }] });
  setReturning(applications, [{ id: "app-1" }]);
});

describe("updateApplicationData", () => {
  it("rewrites the data of a pending application and records who corrected it", async () => {
    const result = await updateApplicationData("app-1", input());

    expect(mockRequireCapability).toHaveBeenCalledWith("applications:edit");
    expect(result).toEqual({ success: true });
    expect(updated.find((row) => row.table === applications)?.values).toMatchObject({
      despesa_aluguel: 1400,
      desconto_solicitado: 40,
      pai_cpf: "52998224725",
      editada_pela_equipe_em: expect.any(String),
      editada_pela_equipe_por: "admin-1",
    });
    expect(updated.find((row) => row.table === students)?.values).toMatchObject({ nome: "Ana Silva", serie: "5º Ano" });
    for (const table of [otherChildren, vehicles, collaboration, benefactors]) {
      expect(deleted.some((row) => row.table === table)).toBe(true);
    }
    expect(inserted.find((row) => row.table === vehicles)?.values).toEqual([
      expect.objectContaining({ application_id: "app-1", marca: "Fiat" }),
    ]);
  });

  it("never touches documents or the family's edit marker", async () => {
    await updateApplicationData("app-1", input());

    expect([...inserted, ...updated, ...deleted].some((row) => row.table === documents)).toBe(false);
    expect(updated.find((row) => row.table === applications)?.values).not.toHaveProperty("atualizada_em");
  });

  it("refuses decided applications and decisions that land while saving", async () => {
    queryFor("applications").findFirst.mockResolvedValueOnce({ id: "app-1", status: "aprovada", students: [{ id: ANA }] });
    expect((await updateApplicationData("app-1", input())).success).toBe(false);
    expect(updated).toHaveLength(0);

    setReturning(applications, []);
    const raced = await updateApplicationData("app-1", input());
    expect(raced).toEqual({ success: false, error: "A solicitação já foi decidida; os dados não podem mais ser alterados." });
    expect(inserted).toHaveLength(0);
  });

  it("only edits the students already stored", async () => {
    const added = input();
    added.alunos.push({ id: PEDRO, nome: "Pedro", serie: "1º Ano", mensalidade: 900 });
    expect((await updateApplicationData("app-1", added)).success).toBe(false);

    const missingId = input() as { alunos: Array<Record<string, unknown>> };
    delete missingId.alunos[0].id;
    expect((await updateApplicationData("app-1", missingId)).success).toBe(false);

    queryFor("applications").findFirst.mockResolvedValueOnce({
      id: "app-1",
      status: "pendente",
      students: [{ id: ANA }, { id: PEDRO }],
    });
    expect((await updateApplicationData("app-1", input())).success).toBe(false);
    expect(updated).toHaveLength(0);
  });

  it("names the field of each validation error", async () => {
    const bad = input();
    bad.pai.cpf = "123";
    bad.veiculos[0].marca = "";

    const result = await updateApplicationData("app-1", bad);

    expect(result).toMatchObject({
      success: false,
      issues: expect.arrayContaining(["CPF do pai: CPF inválido", "Veículo 1: Marca é obrigatória"]),
    });
    expect(updated).toHaveLength(0);
  });

  it("is refused to staff without the capability", async () => {
    mockRequireCapability.mockRejectedValue(new Error("Você não tem permissão para realizar esta ação."));
    await expect(updateApplicationData("app-1", input())).rejects.toThrow(/permissão/);
    expect(updated).toHaveLength(0);
  });
});
