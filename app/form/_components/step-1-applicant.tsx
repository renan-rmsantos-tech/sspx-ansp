"use client";

import { useId } from "react";
import { EMPTY_OTHER_CHILD } from "./form-types";
import type { FormData, OtherChild } from "./form-types";
import { FileUpload } from "./file-upload";
import type { UploadedFile } from "./file-upload";
import { RequiredMark, FieldError, fieldBorder, inputClass } from "./field-ui";
import { ESCOLAS } from "@/lib/data/escolas";
import {
  IDADE_MORADIA,
  IDADE_TRABALHO,
  SITUACOES_ESTUDO,
  idadeEm,
} from "@/lib/data/outros-filhos";

interface Step1Props {
  data: FormData;
  onChange: (data: Partial<FormData>) => void;
  errors: Record<string, string>;
}

export function Step1Applicant({ data, onChange, errors }: Step1Props) {
  const updateField = (field: keyof FormData, value: string) => {
    onChange({ [field]: value });
  };

  const updateFiles = (field: keyof FormData, files: UploadedFile[]) => {
    onChange({ [field]: files });
  };

  const addChild = () => {
    onChange({
      outros_filhos: [...data.outros_filhos, { ...EMPTY_OTHER_CHILD }],
    });
  };

  const removeChild = (index: number) => {
    onChange({
      outros_filhos: data.outros_filhos.filter((_, i) => i !== index),
    });
  };

  const updateChild = (
    index: number,
    field: keyof OtherChild,
    value: string
  ) => {
    const updated = [...data.outros_filhos];
    updated[index] = { ...updated[index], [field]: value };
    onChange({ outros_filhos: updated });
  };

  return (
    <div data-testid="step-1">
      <div className="rounded-lg border border-border bg-surface p-8 max-sm:p-5">
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Dados dos Solicitantes
        </h2>
        <p className="mb-6 text-sm text-muted">
          Informações pessoais dos pais ou responsáveis.
        </p>

        <div className="mb-5">
          <label
            htmlFor="escola-select"
            className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg"
          >
            Escola<RequiredMark />
          </label>
          <select
            id="escola-select"
            value={data.escola}
            onChange={(e) => updateField("escola", e.target.value)}
            aria-invalid={errors.escola ? true : undefined}
            className={inputClass(!!errors.escola)}
            data-testid="escola-select"
          >
            <option value="">Selecione</option>
            {ESCOLAS.map((escola) => (
              <option key={escola} value={escola}>
                {escola}
              </option>
            ))}
          </select>
          <FieldError error={errors.escola} />
        </div>

        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Declaração de vaga do colégio
            <span className="ml-1 font-normal text-muted">(opcional)</span>
          </label>
          <p className="mb-2 text-xs text-muted">
            Se já tiver, envie o documento emitido pelo colégio confirmando a
            disponibilidade da vaga.
          </p>
          <FileUpload
            label="para enviar a declaração de vaga do colégio"
            category="declaracao_vaga"
            files={data.declaracao_vaga}
            onChange={(f) => updateFiles("declaracao_vaga", f)}
            error={errors.declaracao_vaga}
          />
        </div>

        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Carta de recomendação do padre
            <span className="ml-1 font-normal text-muted">(opcional)</span>
          </label>
          <p className="mb-2 text-xs text-muted">
            Se já tiver, envie a carta em que o padre recomenda a família para a bolsa.
          </p>
          <FileUpload
            label="para enviar a carta de recomendação do padre"
            category="carta_recomendacao"
            files={data.carta_recomendacao}
            onChange={(f) => updateFiles("carta_recomendacao", f)}
            error={errors.carta_recomendacao}
          />
        </div>

        <div className="my-6 h-px bg-border" />

        <Field
          label="Nome e sobrenome do pai"
          required
          value={data.pai_nome}
          onChange={(v) => updateField("pai_nome", v)}
          error={errors.pai_nome}
          testId="pai-nome"
        />
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <Field
            label="RG do pai"
            required
            value={data.pai_rg}
            onChange={(v) => updateField("pai_rg", v)}
            error={errors.pai_rg}
            testId="pai-rg"
          />
          <Field
            label="CPF do pai"
            required
            value={data.pai_cpf}
            onChange={(v) => updateField("pai_cpf", v)}
            error={errors.pai_cpf}
            placeholder="000.000.000-00"
            testId="pai-cpf"
          />
        </div>
        <Field
          label="Profissão do pai"
          required
          value={data.pai_profissao}
          onChange={(v) => updateField("pai_profissao", v)}
          error={errors.pai_profissao}
          testId="pai-profissao"
        />
        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Documento do pai (RG ou CPF)
            <RequiredMark />
          </label>
          <FileUpload
            label="para enviar foto do RG ou CPF do pai"
            category="rg_pai"
            files={data.doc_pai}
            onChange={(f) => updateFiles("doc_pai", f)}
            required
            error={errors.doc_pai}
          />
        </div>

        <div className="my-6 h-px bg-border" />

        <Field
          label="Nome e sobrenome da mãe"
          required
          value={data.mae_nome}
          onChange={(v) => updateField("mae_nome", v)}
          error={errors.mae_nome}
          testId="mae-nome"
        />
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <Field
            label="CPF da mãe"
            required
            value={data.mae_cpf}
            onChange={(v) => updateField("mae_cpf", v)}
            error={errors.mae_cpf}
            placeholder="000.000.000-00"
            testId="mae-cpf"
          />
          <Field
            label="Profissão da mãe"
            required
            value={data.mae_profissao}
            onChange={(v) => updateField("mae_profissao", v)}
            error={errors.mae_profissao}
            testId="mae-profissao"
          />
        </div>
        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Documento da mãe (RG ou CPF)
            <RequiredMark />
          </label>
          <FileUpload
            label="para enviar foto do RG ou CPF da mãe"
            category="rg_mae"
            files={data.doc_mae}
            onChange={(f) => updateFiles("doc_mae", f)}
            required
            error={errors.doc_mae}
          />
        </div>

        <div className="my-6 h-px bg-border" />

        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Certidão de Casamento
            <RequiredMark />
          </label>
          <FileUpload
            label="para enviar a Certidão de Casamento"
            category="certidao"
            files={data.certidao_casamento}
            onChange={(f) => updateFiles("certidao_casamento", f)}
            required
            error={errors.certidao_casamento}
          />
        </div>

        <div className="my-6 h-px bg-border" />

        <Field
          label="Endereço completo"
          required
          value={data.endereco}
          onChange={(v) => updateField("endereco", v)}
          error={errors.endereco}
          testId="endereco"
        />
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <Field
            label="CEP"
            required
            value={data.cep}
            onChange={(v) => updateField("cep", v)}
            error={errors.cep}
            placeholder="00000-000"
            testId="cep"
          />
          <Field
            label="Telefone"
            required
            value={data.telefone}
            onChange={(v) => updateField("telefone", v)}
            error={errors.telefone}
            placeholder="(00) 00000-0000"
            testId="telefone"
          />
        </div>
        <Field
          label="E-mail"
          required
          type="email"
          value={data.email}
          onChange={(v) => updateField("email", v)}
          error={errors.email}
          placeholder="exemplo@email.com"
          testId="email"
        />

        <div className="mb-5">
          <label className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg">
            Comprovante de Endereço
            <RequiredMark />
          </label>
          <FileUpload
            label="para enviar comprovante de endereço"
            category="comprovante_endereco"
            files={data.comprovante_endereco}
            onChange={(f) => updateFiles("comprovante_endereco", f)}
            required
            error={errors.comprovante_endereco}
          />
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-border bg-surface p-8 max-sm:p-5">
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Outros Filhos
        </h2>
        <p className="mb-6 text-sm text-muted">
          Informe os demais filhos que não estudam no colégio. Saber onde estudam
          e se já trabalham nos ajuda a entender o orçamento da família.
        </p>

        <div data-testid="filhos-list">
          {data.outros_filhos.map((child, i) => (
            <OtherChildCard
              key={i}
              index={i}
              child={child}
              errors={errors}
              onChange={(field, value) => updateChild(i, field, value)}
              onRemove={() => removeChild(i)}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={addChild}
          className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-gold/10 px-4 py-2 text-[13px] font-medium tracking-wide text-gold transition-colors hover:bg-gold/20"
          data-testid="add-child"
        >
          + Adicionar filho
        </button>
      </div>
    </div>
  );
}

const childLabelClass = "mb-1 block text-xs font-medium tracking-wide text-muted";
const childInputClass = (hasError: boolean) =>
  `w-full rounded-md border px-3 py-2.5 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 ${fieldBorder(hasError)}`;

function OtherChildCard({
  index: i,
  child,
  errors,
  onChange,
  onRemove,
}: {
  index: number;
  child: OtherChild;
  errors: Record<string, string>;
  onChange: (field: keyof OtherChild, value: string) => void;
  onRemove: () => void;
}) {
  const idade = idadeEm(child.nascimento);
  const perguntaTrabalho = idade !== null && idade >= IDADE_TRABALHO;
  const perguntaMoradia = idade !== null && idade >= IDADE_MORADIA;
  const estuda = child.estuda === "publica" || child.estuda === "particular";
  const err = (field: keyof OtherChild) => errors[`filho_${i}_${field}`];

  const text = (
    field: "nome" | "cpf" | "escola_nome" | "escola_mensalidade" | "renda_mensal",
    label: string,
    opts: { required?: boolean; placeholder?: string; money?: boolean; className?: string } = {}
  ) => (
    <div className={opts.className}>
      <label htmlFor={`filho-${field}-${i}`} className={childLabelClass}>
        {label}
        {opts.required && <RequiredMark />}
      </label>
      <input
        id={`filho-${field}-${i}`}
        type="text"
        inputMode={opts.money ? "decimal" : undefined}
        placeholder={opts.placeholder}
        aria-invalid={err(field) ? true : undefined}
        value={child[field]}
        onChange={(e) => onChange(field, e.target.value)}
        className={childInputClass(!!err(field))}
        data-testid={`filho-${field.replace(/_/g, "-")}-${i}`}
      />
      <FieldError error={err(field)} />
    </div>
  );

  const choice = (
    field: "estuda" | "trabalha" | "mora_com_familia",
    label: string,
    options: Array<{ value: string; label: string }>
  ) => (
    <div>
      <label htmlFor={`filho-${field}-${i}`} className={childLabelClass}>
        {label}
        <RequiredMark />
      </label>
      <select
        id={`filho-${field}-${i}`}
        aria-invalid={err(field) ? true : undefined}
        value={child[field]}
        onChange={(e) => onChange(field, e.target.value)}
        className={childInputClass(!!err(field))}
        data-testid={`filho-${field.replace(/_/g, "-")}-${i}`}
      >
        <option value="">Selecione</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldError error={err(field)} />
    </div>
  );

  const SIM_NAO = [
    { value: "sim", label: "Sim" },
    { value: "nao", label: "Não" },
  ];

  return (
    <div
      className="mb-4 rounded-lg border border-border bg-surface p-5"
      data-testid={`filho-card-${i}`}
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm font-medium tracking-wide text-muted">
          Filho {i + 1}
          {idade !== null && ` · ${idade} ${idade === 1 ? "ano" : "anos"}`}
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="grid h-9 w-9 place-items-center rounded-md border border-border bg-surface text-lg text-muted transition-colors hover:border-danger hover:text-danger"
          title="Remover filho"
          aria-label={`Remover filho ${i + 1}`}
          data-testid="remove-child"
        >
          &times;
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3.5 max-sm:grid-cols-1">
        {text("nome", "Nome completo", {
          required: true,
          placeholder: "Nome completo",
          className: "col-span-full max-sm:col-span-1",
        })}
        {text("cpf", "CPF", { required: true, placeholder: "000.000.000-00" })}
        <div>
          <label htmlFor={`filho-nascimento-${i}`} className={childLabelClass}>
            Data de nascimento<RequiredMark />
          </label>
          <input
            id={`filho-nascimento-${i}`}
            type="date"
            aria-invalid={err("nascimento") ? true : undefined}
            value={child.nascimento}
            onChange={(e) => onChange("nascimento", e.target.value)}
            className={childInputClass(!!err("nascimento"))}
            data-testid={`filho-nascimento-${i}`}
          />
          <FieldError error={err("nascimento")} />
        </div>

        <div className="col-span-full max-sm:col-span-1">
          {choice("estuda", "Estuda atualmente?", SITUACOES_ESTUDO)}
        </div>
        {estuda &&
          text("escola_nome", "Nome da escola ou faculdade", {
            placeholder: "Ex.: E.E. Prof. João da Silva",
            className: child.estuda === "particular" ? undefined : "col-span-full max-sm:col-span-1",
          })}
        {child.estuda === "particular" &&
          text("escola_mensalidade", "Mensalidade (R$)", {
            required: true,
            placeholder: "0,00",
            money: true,
          })}

        {perguntaTrabalho && (
          <>
            {choice("trabalha", "Trabalha ou tem renda própria?", SIM_NAO)}
            {child.trabalha === "sim" ? (
              text("renda_mensal", "Renda mensal (R$)", {
                required: true,
                placeholder: "0,00",
                money: true,
              })
            ) : (
              <div className="max-sm:hidden" />
            )}
          </>
        )}
        {perguntaMoradia &&
          choice("mora_com_familia", "Mora na mesma casa que a família?", SIM_NAO)}
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  value,
  onChange,
  error,
  placeholder,
  type = "text",
  testId,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  placeholder?: string;
  type?: string;
  testId?: string;
}) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="mb-5">
      <label
        htmlFor={id}
        className="mb-1.5 block text-[13px] font-medium tracking-wide text-fg"
      >
        {label}
        {required && <RequiredMark />}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`w-full rounded-md border px-3.5 py-2.5 text-[15px] text-fg outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20 ${fieldBorder(!!error)}`}
        data-testid={testId}
      />
      <FieldError error={error} id={errorId} />
    </div>
  );
}
