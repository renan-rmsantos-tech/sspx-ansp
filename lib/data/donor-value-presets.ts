/** Valores sugeridos no cadastro de benfeitor; os mensais também aparecem ao alterar a contribuição. */
export const DONOR_VALUE_PRESETS = {
  mensal: [
    { valor: 80, rotulo: "R$ 80" },
    { valor: 200, rotulo: "R$ 200" },
    { valor: 1200, rotulo: "R$ 1.200 (1 bolsa)" },
  ],
  unica: [
    { valor: 500, rotulo: "R$ 500" },
    { valor: 800, rotulo: "R$ 800" },
    { valor: 1200, rotulo: "R$ 1.200 (1 bolsa mensal)" },
    { valor: 14400, rotulo: "R$ 14.400 (12 bolsas / 1 ano)" },
  ],
} as const;

export const MONTHLY_VALUE_PRESETS = DONOR_VALUE_PRESETS.mensal;
