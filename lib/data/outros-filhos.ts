/** Situação escolar de um filho que não estuda no colégio da Fraternidade. */
export type SituacaoEstudo = "nao" | "publica" | "particular";

export const SITUACOES_ESTUDO: Array<{ value: SituacaoEstudo; label: string }> = [
  { value: "nao", label: "Não estuda" },
  { value: "publica", label: "Estuda em escola ou faculdade pública" },
  { value: "particular", label: "Estuda em escola ou faculdade particular" },
];

export function rotuloEstudo(value: unknown): string | null {
  return SITUACOES_ESTUDO.find((s) => s.value === value)?.label ?? null;
}

/** A partir desta idade o formulário pergunta se o filho trabalha ou tem renda. */
export const IDADE_TRABALHO = 14;
/** A partir desta idade o formulário pergunta se o filho mora com a família. */
export const IDADE_MORADIA = 18;

/**
 * Idade completa em anos numa data (padrão: hoje), a partir de "AAAA-MM-DD".
 * Retorna null para datas vazias, inválidas ou no futuro.
 */
export function idadeEm(nascimento: string | null | undefined, hoje = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento ?? "");
  if (!match) return null;
  const [ano, mes, dia] = [Number(match[1]), Number(match[2]), Number(match[3])];
  let idade = hoje.getFullYear() - ano;
  const mesHoje = hoje.getMonth() + 1;
  if (mesHoje < mes || (mesHoje === mes && hoje.getDate() < dia)) idade -= 1;
  return idade >= 0 ? idade : null;
}
