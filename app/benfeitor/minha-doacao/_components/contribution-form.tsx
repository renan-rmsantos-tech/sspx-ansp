"use client";

import { useState, useTransition } from "react";
import { useServerAction } from "@/components/server-actions";
import { FieldError, inputClass } from "@/app/form/_components/field-ui";
import { MONTHLY_VALUE_PRESETS } from "@/lib/data/donor-value-presets";
import { PUBLIC_MONTHLY_DUE_DAYS } from "@/lib/validations/donor-schema";
import { formatBRL, formatCompetencia, formatLongDate } from "@/lib/donor-self-service/format";
import type { DonorContribution, DonorContributionResult } from "@/lib/donor-self-service/types";
import { FormActions, Notice } from "./panel-ui";

const choiceClass =
  "flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg has-checked:border-accent has-checked:bg-accent/5 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

type Saved = Extract<DonorContributionResult, { success: true }>;

function parseAmount(raw: string): number {
  const n = Number(raw.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** Alteração do valor e do dia de uma contribuição mensal, que valem a partir de `changes_from`. */
export function ContributionForm({
  contribution,
  initialErrors = {},
  onCancel,
  onSaved,
}: {
  contribution: DonorContribution;
  initialErrors?: Record<string, string>;
  onCancel: () => void;
  onSaved: (result: Saved) => void;
}) {
  const updateDonorContribution = useServerAction("updateDonorContribution");
  const isPreset = MONTHLY_VALUE_PRESETS.some((preset) => preset.valor === contribution.valor);
  const [preset, setPreset] = useState<string>(isPreset ? String(contribution.valor) : "outro");
  const [other, setOther] = useState(isPreset ? "" : String(contribution.valor).replace(".", ","));
  const [day, setDay] = useState(String(contribution.dia_vencimento ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>(initialErrors);
  const [pending, startTransition] = useTransition();

  const days: number[] = [...PUBLIC_MONTHLY_DUE_DAYS];
  if (contribution.dia_vencimento && !days.includes(contribution.dia_vencimento)) {
    days.push(contribution.dia_vencimento);
    days.sort((a, b) => a - b);
  }

  const next = contribution.next_due;
  const keepsNext = next && contribution.changes_from && next.competencia < contribution.changes_from;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const valor = preset === "outro" ? parseAmount(other) : Number(preset);
    const dia = Number(day);
    const local: Record<string, string> = {};
    if (!(valor > 0)) local.valor = "Informe um valor maior que zero.";
    if (!days.includes(dia)) local.dia_vencimento = "Escolha o dia do pagamento.";
    if (!local.valor && !local.dia_vencimento && valor === contribution.valor && dia === contribution.dia_vencimento) {
      local._form = "Nenhuma alteração para salvar.";
    }
    setErrors(local);
    if (Object.keys(local).length) return;

    startTransition(async () => {
      try {
        const result = await updateDonorContribution({ pledge_id: contribution.id, valor, dia_vencimento: dia });
        if (result.success) onSaved(result);
        else setErrors(result.errors);
      } catch {
        setErrors({ _form: "Erro de conexão ao salvar. Tente novamente." });
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate data-testid="donor-contribution-form">
      {errors._form && (
        <div className="mb-5">
          <Notice tone="danger">{errors._form}</Notice>
        </div>
      )}

      <fieldset aria-describedby={errors.valor ? "donor-edit-valor-error" : undefined}>
        <legend className="mb-2 text-sm font-medium text-fg">Valor mensal</legend>
        <div className="flex flex-wrap gap-2">
          {MONTHLY_VALUE_PRESETS.map((option) => (
            <label key={option.valor} className={choiceClass}>
              <input
                type="radio"
                name="valor"
                value={option.valor}
                checked={preset === String(option.valor)}
                onChange={() => setPreset(String(option.valor))}
              />
              {option.rotulo}
            </label>
          ))}
          <label className={choiceClass}>
            <input type="radio" name="valor" value="outro" checked={preset === "outro"} onChange={() => setPreset("outro")} />
            Outro valor
          </label>
        </div>
        {preset === "outro" && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-sm text-muted">R$</span>
            <input
              type="text"
              inputMode="decimal"
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="0,00"
              aria-label="Outro valor, em reais"
              aria-invalid={Boolean(errors.valor)}
              className={`${inputClass(Boolean(errors.valor))} max-w-40`}
            />
          </div>
        )}
        <FieldError error={errors.valor} id="donor-edit-valor-error" />
      </fieldset>

      <fieldset className="mt-6" aria-describedby={errors.dia_vencimento ? "donor-edit-dia-error" : "donor-edit-dia-help"}>
        <legend className="mb-2 text-sm font-medium text-fg">Dia do pagamento mensal</legend>
        <div className="flex flex-wrap gap-2">
          {days.map((option) => (
            <label key={option} className={choiceClass}>
              <input
                type="radio"
                name="dia_vencimento"
                value={option}
                checked={day === String(option)}
                onChange={() => setDay(String(option))}
              />
              Dia {option}
            </label>
          ))}
        </div>
        <FieldError error={errors.dia_vencimento} id="donor-edit-dia-error" />
        <p id="donor-edit-dia-help" className="mt-2 text-sm text-muted">
          Se escolher o dia 30, em fevereiro o vencimento será no último dia do mês.
        </p>
      </fieldset>

      {contribution.changes_from && (
        <div className="mt-6">
          <Notice tone="info">
            <p>
              As alterações valem a partir do pagamento de{" "}
              <strong>{formatCompetencia(contribution.changes_from)}</strong>.
            </p>
            {keepsNext && next && (
              <p className="mt-1 text-muted">
                O pagamento de {formatCompetencia(next.competencia)} continua como está: {formatBRL(next.expected_value)},
                com vencimento em {formatLongDate(next.due_date)}.
              </p>
            )}
          </Notice>
        </div>
      )}

      <FormActions pending={pending} pendingLabel="Salvando…" submitLabel="Salvar alterações" onCancel={onCancel} />
    </form>
  );
}
