"use client";

import { useRef, useState, useTransition } from "react";
import { useServerAction } from "@/components/server-actions";
import { FieldError, inputClass } from "@/app/form/_components/field-ui";
import { formatAddressFromViaCep, formatCep, lookupCep } from "@/lib/cep/viacep";
import { PRIORADO_NENHUMA, PRIORADOS_CAPELAS_GROUPS } from "@/lib/data/priorados-capelas";
import { BRAZILIAN_UFS } from "@/lib/validations/donor-schema";
import type { DonorContact, DonorContactInput, DonorContactResult } from "@/lib/donor-self-service/types";
import { FormActions, Notice } from "./panel-ui";

type Saved = Extract<DonorContactResult, { success: true }>;

const labelClass = "mb-1.5 block text-sm font-medium text-fg";

/** Alteração de telefone, endereço e priorado; vale para todos os cadastros deste e-mail. */
export function ContactForm({
  contact,
  initialErrors = {},
  onCancel,
  onSaved,
}: {
  contact: DonorContact;
  initialErrors?: Record<string, string>;
  onCancel: () => void;
  onSaved: (result: Saved) => void;
}) {
  const updateDonorContact = useServerAction("updateDonorContact");
  const [values, setValues] = useState<DonorContactInput>({
    telefone: contact.telefone,
    cep: contact.cep,
    endereco: contact.endereco,
    residence_city: contact.residence_city,
    residence_state: contact.residence_state,
    priorado_capela: contact.priorado_capela,
  });
  const [errors, setErrors] = useState<Record<string, string>>(initialErrors);
  const [cepHint, setCepHint] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const lookupRef = useRef(0);
  const [pending, startTransition] = useTransition();

  const set = (field: keyof DonorContactInput) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));

  async function handleCepBlur() {
    const digits = values.cep.replace(/\D/g, "");
    const sequence = ++lookupRef.current;
    if (digits.length !== 8) {
      setCepLoading(false);
      setCepHint(null);
      return;
    }
    setCepLoading(true);
    const result = await lookupCep(digits);
    if (sequence !== lookupRef.current) return;
    setCepLoading(false);
    if (!result.ok) {
      setCepHint(result.error);
      return;
    }
    const suggestion = formatAddressFromViaCep(result.address);
    setValues((current) => ({
      ...current,
      cep: formatCep(result.address.cep),
      residence_city: result.address.localidade.trim() || current.residence_city,
      residence_state: result.address.uf.trim().toUpperCase() || current.residence_state,
      endereco: suggestion || current.endereco,
    }));
    setCepHint(suggestion ? "Endereço preenchido pelo CEP. Confira e complete com o número." : null);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value.trim()])
    ) as DonorContactInput;
    const local: Record<string, string> = {};
    if (!trimmed.telefone) local.telefone = "Informe seu telefone.";
    if (trimmed.cep.replace(/\D/g, "").length !== 8) local.cep = "Informe um CEP com 8 números.";
    if (!trimmed.endereco) local.endereco = "Informe seu endereço.";
    if (!trimmed.residence_city) local.residence_city = "Informe sua cidade.";
    if (!BRAZILIAN_UFS.includes(trimmed.residence_state as (typeof BRAZILIAN_UFS)[number]))
      local.residence_state = "Selecione uma UF válida.";
    if (!trimmed.priorado_capela) local.priorado_capela = "Selecione o priorado ou capela.";
    const unchanged = (Object.keys(trimmed) as (keyof DonorContactInput)[]).every(
      (key) => trimmed[key] === contact[key]
    );
    if (!Object.keys(local).length && unchanged) local._form = "Nenhuma alteração para salvar.";
    setErrors(local);
    if (Object.keys(local).length) return;

    startTransition(async () => {
      try {
        const result = await updateDonorContact(trimmed);
        if (result.success) onSaved(result);
        else setErrors(result.errors);
      } catch {
        setErrors({ _form: "Erro de conexão ao salvar. Tente novamente." });
      }
    });
  }

  const field = (id: keyof DonorContactInput) => ({
    id: `donor-contact-${id}`,
    "aria-invalid": Boolean(errors[id]),
    "aria-describedby": errors[id] ? `donor-contact-${id}-error` : undefined,
    className: inputClass(Boolean(errors[id])),
  });

  return (
    <form onSubmit={submit} noValidate data-testid="donor-contact-form">
      {errors._form && (
        <div className="mb-5">
          <Notice tone="danger">{errors._form}</Notice>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="donor-contact-telefone" className={labelClass}>Telefone</label>
          <input {...field("telefone")} type="tel" autoComplete="tel" value={values.telefone} onChange={(e) => set("telefone")(e.target.value)} />
          <FieldError error={errors.telefone} id="donor-contact-telefone-error" />
        </div>
        <div>
          <label htmlFor="donor-contact-cep" className={labelClass}>CEP</label>
          <input
            {...field("cep")}
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            value={values.cep}
            onChange={(e) => {
              lookupRef.current += 1;
              setCepLoading(false);
              setCepHint(null);
              set("cep")(formatCep(e.target.value));
            }}
            onBlur={() => void handleCepBlur()}
          />
          {cepLoading && <p className="mt-1 text-xs text-muted">Consultando CEP…</p>}
          {cepHint && !errors.cep && <p className="mt-1 text-xs text-muted" aria-live="polite">{cepHint}</p>}
          <FieldError error={errors.cep} id="donor-contact-cep-error" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="donor-contact-endereco" className={labelClass}>Endereço completo</label>
          <input
            {...field("endereco")}
            type="text"
            autoComplete="street-address"
            placeholder="Rua, número, bairro"
            value={values.endereco}
            onChange={(e) => set("endereco")(e.target.value)}
          />
          <FieldError error={errors.endereco} id="donor-contact-endereco-error" />
        </div>
        <div>
          <label htmlFor="donor-contact-residence_city" className={labelClass}>Cidade de residência</label>
          <input
            {...field("residence_city")}
            type="text"
            autoComplete="address-level2"
            value={values.residence_city}
            onChange={(e) => set("residence_city")(e.target.value)}
          />
          <FieldError error={errors.residence_city} id="donor-contact-residence_city-error" />
        </div>
        <div>
          <label htmlFor="donor-contact-residence_state" className={labelClass}>Estado (UF)</label>
          <select
            {...field("residence_state")}
            autoComplete="address-level1"
            value={values.residence_state}
            onChange={(e) => set("residence_state")(e.target.value)}
          >
            <option value="">Selecione…</option>
            {BRAZILIAN_UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
          </select>
          <FieldError error={errors.residence_state} id="donor-contact-residence_state-error" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="donor-contact-priorado_capela" className={labelClass}>Priorado / Capela que frequenta</label>
          <select
            {...field("priorado_capela")}
            value={values.priorado_capela}
            onChange={(e) => set("priorado_capela")(e.target.value)}
          >
            <option value="">Selecione…</option>
            <option value={PRIORADO_NENHUMA}>Nenhuma</option>
            {PRIORADOS_CAPELAS_GROUPS.map((group) => (
              <optgroup key={group.estado} label={group.estado}>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <FieldError error={errors.priorado_capela} id="donor-contact-priorado_capela-error" />
        </div>
      </div>
      <FormActions pending={pending} pendingLabel="Salvando…" submitLabel="Salvar dados" onCancel={onCancel} />
    </form>
  );
}
