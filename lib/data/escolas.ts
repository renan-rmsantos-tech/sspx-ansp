/**
 * Escolas que aceitam solicitação de bolsa. O nome é gravado como texto em
 * `applications.escola` e aparece no PDF e nos modelos de decisão e contrato
 * (token `{escola}`), então não renomeie um item já usado em solicitações.
 */
export const ESCOLAS = [
  "Colégio São José",
  "Colégio São Bernardo - Niterói",
  "Colégio Sagrado Coração do Menino Jesus - Santa Maria",
] as const;

export type Escola = (typeof ESCOLAS)[number];

export function isEscola(value: string): value is Escola {
  return (ESCOLAS as readonly string[]).includes(value);
}
