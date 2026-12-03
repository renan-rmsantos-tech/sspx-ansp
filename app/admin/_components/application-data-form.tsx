"use client";

import { useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useServerAction } from "@/components/server-actions";
import {
  EMPTY_OTHER_CHILD,
  SERIES_OPTIONS,
  applicationToFormData,
  formDataToSubmission,
  type EditableApplication,
  type FormData,
  type OtherChild,
} from "@/app/form/_components/form-types";
import { ESCOLAS } from "@/lib/data/escolas";
import { IDADE_MORADIA, IDADE_TRABALHO, SITUACOES_ESTUDO, idadeEm } from "@/lib/data/outros-filhos";
import { FINANCIAL_NOTES_MAX } from "@/lib/validations/application-schema";
import { Field } from "./field";
import { Notice } from "./notice";

const INPUT_CLASS = "h-10 bg-surface";
const SELECT_CLASS = "w-full [&>select]:h-10 [&>select]:bg-surface";

const EXPENSES: Array<[keyof FormData, string]> = [
  ["despesa_aluguel", "Aluguel"],
  ["despesa_servicos", "Serviços (luz, água, gás, taxas)"],
  ["despesa_tv", "TV / streaming"],
  ["despesa_celular_plano", "Plano de celular"],
  ["despesa_celular_parcelas", "Parcelas de aparelhos celular"],
  ["despesa_internet", "Plano de internet"],
];

/** Dados do detalhe → formulário, sem documentos e só com as indicações preenchidas. */
function initialFormData(detail: Record<string, unknown>): FormData {
  const data = applicationToFormData({ ...(detail as unknown as EditableApplication), documents: [] });
  return { ...data, indicacao_benfeitores: data.indicacao_benfeitores.filter((b) => b.nome.trim() || b.email.trim()) };
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <fieldset className="space-y-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-semibold text-fg">{title}</legend>
        {action}
      </div>
      {children}
    </fieldset>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  inputMode,
  placeholder,
  testId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: "decimal" | "numeric" | "email" | "tel";
  placeholder?: string;
  testId?: string;
}) {
  return (
    <Field label={label}>
      {(a11y) => (
        <Input
          {...a11y}
          type={type}
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
          data-testid={testId}
        />
      )}
    </Field>
  );
}

function YesNoField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: "" | "sim" | "nao";
  onChange: (value: "" | "sim" | "nao") => void;
}) {
  return (
    <Field label={label}>
      {(a11y) => (
        <NativeSelect
          {...a11y}
          value={value}
          onChange={(event) => onChange(event.target.value as "" | "sim" | "nao")}
          className={SELECT_CLASS}
        >
          <NativeSelectOption value="">Não informado</NativeSelectOption>
          <NativeSelectOption value="sim">Sim</NativeSelectOption>
          <NativeSelectOption value="nao">Não</NativeSelectOption>
        </NativeSelect>
      )}
    </Field>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" size="sm" variant="ghost" onClick={onClick} aria-label={label}>
      <Trash2 aria-hidden="true" /> Remover
    </Button>
  );
}

function AddButton({ children, onClick, testId }: { children: ReactNode; onClick: () => void; testId?: string }) {
  return (
    <Button type="button" size="sm" variant="outline" onClick={onClick} data-testid={testId}>
      <Plus aria-hidden="true" /> {children}
    </Button>
  );
}

/**
 * Correção dos dados da solicitação pela administração. Os documentos ficam
 * de fora: a equipe pede à família um documento novo pelas pendências.
 */
export function ApplicationDataForm({
  applicationId,
  detail,
  onSaved,
  onCancel,
}: {
  applicationId: string;
  detail: Record<string, unknown>;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const updateApplicationData = useServerAction("updateApplicationData");
  const [form, setForm] = useState<FormData>(() => initialFormData(detail));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ text: string; issues?: string[] } | null>(null);

  const set = <K extends keyof FormData>(key: K, value: FormData[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const setStudent = (index: number, patch: Partial<FormData["alunos"][number]>) =>
    setForm((prev) => ({ ...prev, alunos: prev.alunos.map((a, i) => (i === index ? { ...a, ...patch } : a)) }));
  const setChild = (index: number, patch: Partial<OtherChild>) =>
    setForm((prev) => ({ ...prev, outros_filhos: prev.outros_filhos.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));
  const setVehicle = (index: number, patch: Partial<FormData["veiculos"][number]>) =>
    setForm((prev) => ({ ...prev, veiculos: prev.veiculos.map((v, i) => (i === index ? { ...v, ...patch } : v)) }));
  const setBenefactor = (index: number, patch: Partial<FormData["indicacao_benfeitores"][number]>) =>
    setForm((prev) => ({
      ...prev,
      indicacao_benfeitores: prev.indicacao_benfeitores.map((b, i) => (i === index ? { ...b, ...patch } : b)),
    }));
  const setCollaboration = (patch: Partial<FormData["colaboracao"]>) =>
    setForm((prev) => ({ ...prev, colaboracao: { ...prev.colaboracao, ...patch } }));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payload = formDataToSubmission(form, { compromisso_contribuicao: true, ciencia_confidencialidade: true });
      const result = await updateApplicationData(applicationId, payload);
      if (result.success) onSaved();
      else setError({ text: result.error, issues: result.issues });
    } catch {
      setError({ text: "Erro de conexão. Tente novamente." });
    } finally {
      setSaving(false);
    }
  }

  const c = form.colaboracao;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      noValidate
      className="space-y-6"
      data-testid="application-data-form"
    >
      <Notice tone="neutral">
        Você está corrigindo os dados enviados pela família. Os documentos não são alterados aqui: para pedir outro
        documento, use as pendências na aba Documentos.
      </Notice>

      <Section title="Responsáveis e contato">
        <Grid>
          <Field label="Escola">
            {(a11y) => (
              <NativeSelect
                {...a11y}
                value={form.escola}
                onChange={(event) => set("escola", event.target.value)}
                className={SELECT_CLASS}
              >
                {/* Um valor antigo, fora da lista atual, aparece em vez de ser trocado em silêncio. */}
                {[...new Set([form.escola, ...ESCOLAS])].filter(Boolean).map((escola) => (
                  <NativeSelectOption key={escola} value={escola}>
                    {escola}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
          <TextField label="Nome do pai" value={form.pai_nome} onChange={(v) => set("pai_nome", v)} testId="edit-pai-nome" />
          <TextField label="RG do pai" value={form.pai_rg} onChange={(v) => set("pai_rg", v)} />
          <TextField label="CPF do pai" value={form.pai_cpf} onChange={(v) => set("pai_cpf", v)} inputMode="numeric" />
          <TextField label="Profissão do pai" value={form.pai_profissao} onChange={(v) => set("pai_profissao", v)} />
          <TextField label="Nome da mãe" value={form.mae_nome} onChange={(v) => set("mae_nome", v)} />
          <TextField label="CPF da mãe" value={form.mae_cpf} onChange={(v) => set("mae_cpf", v)} inputMode="numeric" />
          <TextField label="Profissão da mãe" value={form.mae_profissao} onChange={(v) => set("mae_profissao", v)} />
          <TextField label="Telefone" value={form.telefone} onChange={(v) => set("telefone", v)} inputMode="tel" />
          <TextField label="E-mail" value={form.email} onChange={(v) => set("email", v)} type="email" />
          <TextField label="Endereço" value={form.endereco} onChange={(v) => set("endereco", v)} />
          <TextField label="CEP" value={form.cep} onChange={(v) => set("cep", v)} inputMode="numeric" />
        </Grid>
      </Section>

      <Section title="Alunos">
        {form.alunos.map((aluno, index) => (
          <div key={aluno.id ?? index} className="rounded-md border border-border bg-bg/50 p-3">
            <Grid>
              <TextField label="Nome" value={aluno.nome} onChange={(v) => setStudent(index, { nome: v })} />
              <TextField label="CPF" value={aluno.cpf} onChange={(v) => setStudent(index, { cpf: v })} inputMode="numeric" />
              <Field label="Série">
                {(a11y) => (
                  <NativeSelect
                    {...a11y}
                    value={aluno.serie}
                    onChange={(event) => setStudent(index, { serie: event.target.value })}
                    className={SELECT_CLASS}
                  >
                    {/* Séries antigas, fora da lista atual, continuam selecionáveis. */}
                    {[...new Set([aluno.serie, ...SERIES_OPTIONS])].filter(Boolean).map((serie) => (
                      <NativeSelectOption key={serie} value={serie}>
                        {serie}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <TextField
                label="Mensalidade (R$)"
                value={aluno.mensalidade}
                onChange={(v) => setStudent(index, { mensalidade: v })}
                inputMode="decimal"
              />
            </Grid>
          </div>
        ))}
        <p className="text-xs text-muted">
          Incluir ou excluir um aluno exige os documentos dele; peça à família pela conta.
        </p>
        <div className="max-w-xs">
          <TextField
            label="Desconto solicitado (%)"
            value={form.desconto_solicitado}
            onChange={(v) => set("desconto_solicitado", v)}
            inputMode="decimal"
          />
        </div>
      </Section>

      <Section
        title="Outros filhos"
        action={
          <AddButton onClick={() => set("outros_filhos", [...form.outros_filhos, { ...EMPTY_OTHER_CHILD }])}>
            Adicionar filho
          </AddButton>
        }
      >
        {form.outros_filhos.length === 0 && <p className="text-sm text-muted">Nenhum outro filho informado.</p>}
        {form.outros_filhos.map((child, index) => {
          // Como no formulário da família: trabalho e moradia só a partir da idade em que são perguntados.
          const idade = idadeEm(child.nascimento) ?? 0;
          return (
            <div key={index} className="space-y-3 rounded-md border border-border bg-bg/50 p-3">
              <Grid>
                <TextField label="Nome" value={child.nome} onChange={(v) => setChild(index, { nome: v })} />
                <TextField label="CPF" value={child.cpf} onChange={(v) => setChild(index, { cpf: v })} inputMode="numeric" />
                <TextField
                  label="Nascimento"
                  type="date"
                  value={child.nascimento}
                  onChange={(v) => setChild(index, { nascimento: v })}
                />
                <Field label="Estudo">
                  {(a11y) => (
                    <NativeSelect
                      {...a11y}
                      value={child.estuda}
                      onChange={(event) => setChild(index, { estuda: event.target.value as OtherChild["estuda"] })}
                      className={SELECT_CLASS}
                    >
                      <NativeSelectOption value="">Não informado</NativeSelectOption>
                      {SITUACOES_ESTUDO.map((situacao) => (
                        <NativeSelectOption key={situacao.value} value={situacao.value}>
                          {situacao.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                {child.estuda && child.estuda !== "nao" && (
                  <TextField
                    label="Escola ou faculdade"
                    value={child.escola_nome}
                    onChange={(v) => setChild(index, { escola_nome: v })}
                  />
                )}
                {child.estuda === "particular" && (
                  <TextField
                    label="Mensalidade (R$)"
                    value={child.escola_mensalidade}
                    onChange={(v) => setChild(index, { escola_mensalidade: v })}
                    inputMode="decimal"
                  />
                )}
                {idade >= IDADE_TRABALHO && (
                  <YesNoField label="Trabalha ou tem renda" value={child.trabalha} onChange={(v) => setChild(index, { trabalha: v })} />
                )}
                {idade >= IDADE_TRABALHO && child.trabalha === "sim" && (
                  <TextField
                    label="Renda mensal (R$)"
                    value={child.renda_mensal}
                    onChange={(v) => setChild(index, { renda_mensal: v })}
                    inputMode="decimal"
                  />
                )}
                {idade >= IDADE_MORADIA && (
                  <YesNoField
                    label="Mora com a família"
                    value={child.mora_com_familia}
                    onChange={(v) => setChild(index, { mora_com_familia: v })}
                  />
                )}
              </Grid>
              <RemoveButton
                label={`Remover ${child.nome || "filho"}`}
                onClick={() => set("outros_filhos", form.outros_filhos.filter((_, i) => i !== index))}
              />
            </div>
          );
        })}
      </Section>

      <Section title="Renda">
        <Grid>
          <TextField label="Renda do pai (R$)" value={form.renda_pai} onChange={(v) => set("renda_pai", v)} inputMode="decimal" />
          <TextField label="Renda da mãe (R$)" value={form.renda_mae} onChange={(v) => set("renda_mae", v)} inputMode="decimal" />
          <TextField
            label="Outras rendas (R$)"
            value={form.renda_outros}
            onChange={(v) => set("renda_outros", v)}
            inputMode="decimal"
          />
          <TextField
            label="Pessoas no domicílio"
            value={form.pessoas_domicilio}
            onChange={(v) => set("pessoas_domicilio", v)}
            inputMode="numeric"
          />
        </Grid>
      </Section>

      <Section title="Despesas mensais">
        <Grid>
          {EXPENSES.map(([key, label]) => (
            <TextField
              key={key}
              label={`${label} (R$)`}
              value={form[key] as string}
              onChange={(v) => set(key, v)}
              inputMode="decimal"
              testId={`edit-${key}`}
            />
          ))}
        </Grid>
        <Field label="Observações financeiras">
          {(a11y) => (
            <Textarea
              {...a11y}
              rows={3}
              maxLength={FINANCIAL_NOTES_MAX}
              value={form.observacoes_financeiras}
              onChange={(event) => set("observacoes_financeiras", event.target.value)}
              className="bg-surface"
              data-testid="edit-observacoes_financeiras"
            />
          )}
        </Field>
      </Section>

      <Section
        title="Veículos"
        action={
          <AddButton onClick={() => set("veiculos", [...form.veiculos, { marca: "", modelo: "", ano: "" }])}>
            Adicionar veículo
          </AddButton>
        }
      >
        {form.veiculos.length === 0 && <p className="text-sm text-muted">Nenhum veículo informado.</p>}
        {form.veiculos.map((vehicle, index) => (
          <div key={index} className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
              <TextField label="Marca" value={vehicle.marca} onChange={(v) => setVehicle(index, { marca: v })} />
              <TextField label="Modelo" value={vehicle.modelo} onChange={(v) => setVehicle(index, { modelo: v })} />
              <TextField label="Ano" value={vehicle.ano} onChange={(v) => setVehicle(index, { ano: v })} inputMode="numeric" />
            </div>
            <RemoveButton
              label={`Remover veículo ${index + 1}`}
              onClick={() => set("veiculos", form.veiculos.filter((_, i) => i !== index))}
            />
          </div>
        ))}
      </Section>

      <Section title="Colaboração voluntária">
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex h-10 items-center gap-2">
              <Checkbox
                id={`${applicationId}-limpeza`}
                checked={c.limpeza}
                onCheckedChange={(checked) => setCollaboration({ limpeza: checked === true })}
              />
              <label htmlFor={`${applicationId}-limpeza`} className="cursor-pointer text-sm text-fg">
                Limpeza
              </label>
            </div>
            {c.limpeza && (
              <div className="w-40">
                <TextField
                  label="Vezes por semana"
                  value={c.limpeza_vezes_semana}
                  onChange={(v) => setCollaboration({ limpeza_vezes_semana: v })}
                  inputMode="numeric"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex h-10 items-center gap-2">
              <Checkbox
                id={`${applicationId}-mutirao`}
                checked={c.mutirao}
                onCheckedChange={(checked) => setCollaboration({ mutirao: checked === true })}
              />
              <label htmlFor={`${applicationId}-mutirao`} className="cursor-pointer text-sm text-fg">
                Mutirão
              </label>
            </div>
            {c.mutirao && (
              <div className="w-40">
                <TextField
                  label="Sábados"
                  value={c.mutirao_sabados}
                  onChange={(v) => setCollaboration({ mutirao_sabados: v })}
                  inputMode="numeric"
                />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${applicationId}-arrecadacao`}
              checked={c.arrecadacao}
              onCheckedChange={(checked) => setCollaboration({ arrecadacao: checked === true })}
            />
            <label htmlFor={`${applicationId}-arrecadacao`} className="cursor-pointer text-sm text-fg">
              Arrecadação
            </label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${applicationId}-benfeitores`}
              checked={c.benfeitores}
              onCheckedChange={(checked) => setCollaboration({ benfeitores: checked === true })}
            />
            <label htmlFor={`${applicationId}-benfeitores`} className="cursor-pointer text-sm text-fg">
              Buscar benfeitores
            </label>
          </div>
          <TextField label="Outras formas de colaborar" value={c.outros} onChange={(v) => setCollaboration({ outros: v })} />
        </div>
      </Section>

      <Section
        title="Indicação de benfeitores"
        action={
          <AddButton
            onClick={() => set("indicacao_benfeitores", [...form.indicacao_benfeitores, { nome: "", email: "" }])}
          >
            Adicionar benfeitor
          </AddButton>
        }
      >
        {form.indicacao_benfeitores.length === 0 && <p className="text-sm text-muted">Nenhuma indicação.</p>}
        {form.indicacao_benfeitores.map((benefactor, index) => (
          <div key={index} className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
              <TextField label="Nome" value={benefactor.nome} onChange={(v) => setBenefactor(index, { nome: v })} />
              <TextField
                label="E-mail"
                type="email"
                value={benefactor.email}
                onChange={(v) => setBenefactor(index, { email: v })}
              />
            </div>
            <RemoveButton
              label={`Remover benfeitor ${index + 1}`}
              onClick={() => set("indicacao_benfeitores", form.indicacao_benfeitores.filter((_, i) => i !== index))}
            />
          </div>
        ))}
      </Section>

      {error && (
        <Notice tone="danger" data-testid="application-data-error">
          <p>{error.text}</p>
          {error.issues && error.issues.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {error.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-5">
        <Button type="submit" size="lg" disabled={saving} data-testid="application-data-save">
          {saving ? "Salvando…" : "Salvar alterações"}
        </Button>
        <Button type="button" size="lg" variant="outline" disabled={saving} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
