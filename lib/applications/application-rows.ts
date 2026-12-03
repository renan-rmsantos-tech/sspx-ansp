import { benefactors, collaboration, otherChildren, vehicles } from "@/lib/db/schema";
import type { db } from "@/lib/db";

/**
 * Linhas do banco montadas a partir dos dados da solicitação. O envio, a
 * edição pela família e a edição pela administração gravam pelo mesmo código.
 */

/** Dados da solicitação sem os documentos: o que todas as gravações têm em comum. */
export interface ApplicationData {
  escola: string;
  pai: { nome: string; rg: string; cpf: string; profissao?: string };
  mae: { nome: string; cpf: string; profissao?: string };
  endereco: string;
  cep?: string;
  telefone: string;
  email?: string;
  outros_filhos: Array<{
    nome: string;
    cpf?: string;
    nascimento: string;
    estuda: "nao" | "publica" | "particular";
    escola_nome?: string;
    escola_mensalidade?: number;
    trabalha?: boolean;
    renda_mensal?: number;
    mora_com_familia?: boolean;
  }>;
  desconto_solicitado: number;
  renda: { pai?: number; mae?: number; outros?: number; pessoas: number };
  despesas: {
    aluguel?: number;
    servicos?: number;
    tv?: number;
    celular_plano?: number;
    celular_parcelas?: number;
    internet?: number;
  };
  observacoes_financeiras?: string;
  veiculos: Array<{ marca: string; modelo: string; ano: string }>;
  colaboracao: {
    limpeza?: { ativo: boolean; vezes_semana?: number };
    mutirao?: { ativo: boolean; sabados?: number };
    arrecadacao?: boolean;
    benfeitores?: boolean;
    outros?: string;
  };
  indicacao_benfeitores: Array<{ nome: string; email: string }>;
}

export interface StudentData {
  nome: string;
  cpf?: string;
  serie: string;
  mensalidade: number;
}

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Colunas de `applications` preenchidas pelo formulário. */
export function applicationValues(data: ApplicationData) {
  return {
    escola: data.escola,
    pai_nome: data.pai.nome,
    pai_rg: data.pai.rg,
    pai_cpf: data.pai.cpf.replace(/\D/g, ""),
    pai_profissao: data.pai.profissao || null,
    mae_nome: data.mae.nome,
    mae_cpf: data.mae.cpf.replace(/\D/g, ""),
    mae_profissao: data.mae.profissao || null,
    endereco: data.endereco,
    cep: data.cep || null,
    telefone: data.telefone,
    email: data.email || null,
    renda_pai: data.renda.pai ?? null,
    renda_mae: data.renda.mae ?? null,
    renda_outros: data.renda.outros ?? null,
    pessoas_domicilio: data.renda.pessoas,
    despesa_aluguel: data.despesas.aluguel ?? null,
    despesa_servicos: data.despesas.servicos ?? null,
    despesa_tv: data.despesas.tv ?? null,
    despesa_celular_plano: data.despesas.celular_plano ?? null,
    despesa_celular_parcelas: data.despesas.celular_parcelas ?? null,
    despesa_internet: data.despesas.internet ?? null,
    observacoes_financeiras: data.observacoes_financeiras || null,
    desconto_solicitado: data.desconto_solicitado,
  };
}

export function studentValues(s: StudentData) {
  return {
    nome: s.nome,
    cpf: s.cpf?.replace(/\D/g, "") || null,
    serie: s.serie,
    mensalidade: s.mensalidade,
  };
}

/** Outros filhos, veículos, colaboração e benfeitores indicados. */
export async function insertFamilyRows(tx: Transaction, id: string, data: ApplicationData) {
  if (data.outros_filhos.length > 0) {
    await tx.insert(otherChildren).values(
      data.outros_filhos.map((c) => ({
        application_id: id,
        nome: c.nome,
        cpf: c.cpf?.replace(/\D/g, "") || null,
        nascimento: c.nascimento,
        estuda: c.estuda,
        escola_nome: c.estuda !== "nao" ? c.escola_nome?.trim() || null : null,
        escola_mensalidade: c.estuda === "particular" ? (c.escola_mensalidade ?? null) : null,
        trabalha: c.trabalha ?? null,
        renda_mensal: c.trabalha ? (c.renda_mensal ?? null) : null,
        mora_com_familia: c.mora_com_familia ?? null,
      }))
    );
  }

  if (data.veiculos.length > 0) {
    await tx.insert(vehicles).values(
      data.veiculos.map((v) => ({
        application_id: id,
        marca: v.marca,
        modelo: v.modelo,
        ano: v.ano,
      }))
    );
  }

  await tx.insert(collaboration).values({
    application_id: id,
    limpeza: data.colaboracao.limpeza?.ativo ?? false,
    limpeza_vezes_semana: data.colaboracao.limpeza?.vezes_semana ?? null,
    mutirao: data.colaboracao.mutirao?.ativo ?? false,
    mutirao_sabados: data.colaboracao.mutirao?.sabados ?? null,
    arrecadacao: data.colaboracao.arrecadacao ?? false,
    buscar_benfeitores: data.colaboracao.benfeitores ?? false,
    outros: data.colaboracao.outros ?? null,
  });

  if (data.indicacao_benfeitores.length > 0) {
    await tx.insert(benefactors).values(
      data.indicacao_benfeitores.map((b) => ({
        application_id: id,
        nome: b.nome,
        email: b.email,
      }))
    );
  }
}
