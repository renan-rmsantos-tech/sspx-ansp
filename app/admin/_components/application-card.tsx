"use client";

import { useState, useCallback, useEffect } from "react";
import { FileDown, FileSignature, Pencil, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApplicationDataForm } from "./application-data-form";
import { ApplicationDetail, type DetailTab } from "./application-detail";
import { DecisionActions, type DecisionMode } from "./decision-actions";
import { PdfPreviewModal } from "./pdf-preview-modal";
import { IssuedDocuments } from "./issued-documents";
import { ApplicationObservations } from "./application-observations";
import { ActionBar } from "./action-bar";
import { DataGrid, DataItem } from "./data-grid";
import { Notice } from "./notice";
import { RecordRow } from "./record-row";
import { STATUS_LABELS, STATUS_TONES, type ApplicationStatus } from "./status-labels";
import { StatusPill } from "./status-pill";
import { useServerAction } from "@/components/server-actions";

export interface ApplicationSummary {
  id: string;
  status: ApplicationStatus;
  escola: string;
  pai_nome: string;
  mae_nome: string;
  data_envio: string;
  desconto_solicitado: number;
  desconto_concedido?: number | null;
  motivo?: string | null;
  data_decisao?: string | null;
  students: Array<{ id: string; nome: string; serie: string; mensalidade: number }>;
  /** Pendências de documento ainda abertas ou reenviadas. */
  document_requests?: Array<{ status: "aberta" | "reenviada" | "resolvida" | "cancelada" }>;
  /** Pedidos de esclarecimento ainda abertos ou respondidos. */
  clarification_requests?: Array<{ status: "aberta" | "respondida" | "resolvida" | "cancelada" }>;
  /** Última alteração feita pela família depois do envio. */
  atualizada_em?: string | null;
  /** Última correção dos dados feita pela administração. */
  editada_pela_equipe_em?: string | null;
}

type DocumentRequestStatusList = ApplicationSummary["document_requests"];

/** Selo da lista: documento reenviado para conferir ou aguardando a família. */
export function DocumentRequestsBadge({ requests }: { requests: DocumentRequestStatusList }) {
  const resubmitted = requests?.filter((r) => r.status === "reenviada").length ?? 0;
  const waiting = requests?.filter((r) => r.status === "aberta").length ?? 0;
  if (resubmitted > 0) {
    return (
      <StatusPill tone="accent" data-testid="requests-badge">
        {resubmitted === 1 ? "Documento reenviado" : `${resubmitted} documentos reenviados`}
      </StatusPill>
    );
  }
  if (waiting > 0) {
    return (
      <StatusPill tone="warn" data-testid="requests-badge">
        {waiting === 1 ? "Documento pendente" : `${waiting} documentos pendentes`}
      </StatusPill>
    );
  }
  return null;
}

/** Selo da lista: esclarecimento respondido para conferir ou aguardando a família. */
export function ClarificationRequestsBadge({ requests }: { requests: ApplicationSummary["clarification_requests"] }) {
  const answered = requests?.filter((r) => r.status === "respondida").length ?? 0;
  const waiting = requests?.filter((r) => r.status === "aberta").length ?? 0;
  if (answered > 0) {
    return (
      <StatusPill tone="accent" data-testid="clarifications-badge">
        {answered === 1 ? "Esclarecimento respondido" : `${answered} esclarecimentos respondidos`}
      </StatusPill>
    );
  }
  if (waiting > 0) {
    return (
      <StatusPill tone="warn" data-testid="clarifications-badge">
        {waiting === 1 ? "Esclarecimento pendente" : `${waiting} esclarecimentos pendentes`}
      </StatusPill>
    );
  }
  return null;
}

export type DecisionHandler = (
  id: string,
  status: ApplicationStatus,
  desconto_concedido?: number | null,
  motivo?: string | null
) => void;

interface ApplicationCardProps {
  application: ApplicationSummary;
  onDecision: DecisionHandler;
  defaultOpen?: boolean;
  /** Aba do detalhe na primeira abertura; o padrão depende da situação e dos documentos. */
  defaultTab?: DetailTab;
  /** Formulário de decisão já aberto (somente solicitações pendentes). */
  defaultDecisionMode?: DecisionMode;
  /** Dados da lista mudaram depois de uma correção pela administração. */
  onUpdated?: (id: string, patch: Partial<ApplicationSummary>) => void;
  /** Abre já no formulário de correção dos dados (protótipos). */
  defaultEditing?: boolean;
}

type Preview = { pdfBase64: string; filename: string; title: string };
type PdfResult = { pdfBase64: string; filename: string } | { error: string };

function formatDate(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString("pt-BR") : "—";
}

function sum(values: Array<number | null | undefined>): number {
  return values.reduce<number>((total, value) => total + (Number(value) || 0), 0);
}

export function ApplicationCard({
  application,
  onDecision,
  defaultOpen = false,
  defaultTab,
  defaultDecisionMode,
  onUpdated,
  defaultEditing = false,
}: ApplicationCardProps) {
  const getApplicationDetail = useServerAction("getApplicationDetail");
  const exportDecision = useServerAction("exportDecision");
  const exportContract = useServerAction("exportContract");
  const exportApplication = useServerAction("exportApplication");
  const [open, setOpen] = useState(defaultOpen);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [pending, setPending] = useState<"data" | "decision" | "contract" | null>(null);
  const [errors, setErrors] = useState<{ data?: string; decision?: string; contract?: string }>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [editing, setEditing] = useState(defaultEditing && application.status === "pendente");
  const [savedNotice, setSavedNotice] = useState(false);

  // Depois de salvar, relê o detalhe e atualiza o título e o resumo da lista.
  const handleSaved = useCallback(async () => {
    setEditing(false);
    setSavedNotice(true);
    const result = await getApplicationDetail(application.id).catch(() => null);
    const fresh = result?.data as Record<string, unknown> | null | undefined;
    if (!fresh) return;
    setDetail(fresh);
    onUpdated?.(application.id, {
      escola: fresh.escola as string,
      pai_nome: fresh.pai_nome as string,
      mae_nome: fresh.mae_nome as string,
      desconto_solicitado: Number(fresh.desconto_solicitado),
      editada_pela_equipe_em: (fresh.editada_pela_equipe_em as string | null) ?? null,
      students: ((fresh.students as Array<Record<string, unknown>>) ?? []).map((student) => ({
        id: String(student.id),
        nome: String(student.nome),
        serie: String(student.serie),
        mensalidade: Number(student.mensalidade),
      })),
    });
  }, [application.id, getApplicationDetail, onUpdated]);

  // O detalhe é buscado na primeira abertura (inclusive quando a linha já vem
  // aberta por padrão); o estado "carregando" é derivado, sem setState síncrono.
  useEffect(() => {
    if (!open || detail || detailError) return;
    let cancelled = false;
    getApplicationDetail(application.id)
      .then((result) => {
        if (cancelled) return;
        if (result.data) setDetail(result.data as Record<string, unknown>);
        else setDetailError(true);
      })
      .catch(() => {
        if (!cancelled) setDetailError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, detail, detailError, application.id, getApplicationDetail]);

  const runExport = useCallback(
    async (kind: "data" | "decision" | "contract", action: (id: string) => Promise<PdfResult>, title: string) => {
      setPending(kind);
      setErrors((prev) => ({ ...prev, [kind]: undefined }));
      const result = await action(application.id);
      if ("pdfBase64" in result) {
        setPreview({ pdfBase64: result.pdfBase64, filename: result.filename, title });
      } else {
        setErrors((prev) => ({ ...prev, [kind]: result.error }));
      }
      setPending(null);
    },
    [application.id]
  );

  const decided = application.status !== "pendente";
  const approved = application.status === "aprovada";
  const loading = open && !detail && !detailError;

  const decisionPanel = decided ? (
    <div className="space-y-4" data-testid="decision-info">
      <Notice
        tone={approved ? "success" : "danger"}
        role="status"
        title={approved ? `Aprovada com ${application.desconto_concedido ?? 0}% de desconto` : "Rejeitada"}
      >
        Registrada em {formatDate(application.data_decisao)}. {application.motivo || "Sem motivo registrado."}
      </Notice>
      <DataGrid cols={3}>
        <DataItem label="Desconto solicitado" value={`${application.desconto_solicitado}%`} />
        <DataItem
          label="Desconto concedido"
          value={application.desconto_concedido != null ? `${application.desconto_concedido}%` : "—"}
        />
        <DataItem label="Data da decisão" value={formatDate(application.data_decisao)} />
      </DataGrid>
      <IssuedDocuments applicationId={application.id} />
    </div>
  ) : (
    <DecisionActions
      applicationId={application.id}
      requestedDiscount={application.desconto_solicitado}
      familyIncome={detail ? sum([detail.renda_pai as number, detail.renda_mae as number, detail.renda_outros as number]) : undefined}
      monthlyTuition={sum(application.students.map((student) => student.mensalidade))}
      onDecision={onDecision}
      defaultMode={defaultDecisionMode}
    />
  );

  return (
    <RecordRow
      data-testid={`application-card-${application.id}`}
      toggleTestId="card-toggle"
      detailTestId="card-detail"
      open={open}
      onOpenChange={setOpen}
      title={`${application.pai_nome} e ${application.mae_nome}`}
      meta={
        <>
          <span>{application.escola}</span>
          <span data-testid="student-count">
            {application.students.length} {application.students.length === 1 ? "aluno" : "alunos"}
          </span>
          <span>Enviada em {formatDate(application.data_envio)}</span>
          {application.atualizada_em && (
            <span data-testid="updated-by-family-meta">Alterada pela família em {formatDate(application.atualizada_em)}</span>
          )}
          {application.editada_pela_equipe_em && (
            <span data-testid="edited-by-staff-meta">
              Corrigida pela administração em {formatDate(application.editada_pela_equipe_em)}
            </span>
          )}
          <DocumentRequestsBadge requests={application.document_requests} />
          <ClarificationRequestsBadge requests={application.clarification_requests} />
        </>
      }
      status={
        <StatusPill tone={STATUS_TONES[application.status]} data-testid="status-badge">
          {STATUS_LABELS[application.status]}
        </StatusPill>
      }
    >
      {preview && (
        <PdfPreviewModal
          pdfBase64={preview.pdfBase64}
          filename={preview.filename}
          title={preview.title}
          onClose={() => setPreview(null)}
        />
      )}

      {loading ? (
        <p className="py-4 text-center text-sm text-muted">Carregando…</p>
      ) : detail && editing ? (
        <ApplicationDataForm
          applicationId={application.id}
          detail={detail}
          onSaved={() => void handleSaved()}
          onCancel={() => setEditing(false)}
        />
      ) : detail ? (
        <>
          {savedNotice && (
            <Notice tone="success" className="mb-4" data-testid="application-data-saved">
              Dados da solicitação atualizados.
            </Notice>
          )}
          <ApplicationDetail
            detail={detail}
            status={application.status}
            defaultTab={defaultTab}
            decisionPanel={decisionPanel}
            afterResumo={<ApplicationObservations applicationId={application.id} />}
          />
        </>
      ) : (
        <Notice tone="danger">Erro ao carregar detalhes.</Notice>
      )}

      {(errors.data || errors.decision || errors.contract) && (
        <div className="mt-4 space-y-2">
          {errors.data && (
            <Notice tone="danger" data-testid="export-data-error">
              {errors.data}
            </Notice>
          )}
          {errors.decision && (
            <Notice tone="danger" data-testid="export-error">
              {errors.decision}
            </Notice>
          )}
          {errors.contract && (
            <Notice tone="danger" data-testid="contract-error">
              {errors.contract}
            </Notice>
          )}
        </div>
      )}

      {!editing && (
        <ActionBar note="Os PDFs são gerados com o cabeçalho e os modelos configurados.">
          {!decided && detail && (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                setSavedNotice(false);
                setEditing(true);
              }}
              data-testid="edit-data-button"
            >
              <Pencil aria-hidden="true" /> Editar dados
            </Button>
          )}
          <Button
            variant="outline"
            size="lg"
            disabled={pending === "data"}
            onClick={() => void runExport("data", exportApplication, "Dados da Solicitação")}
            data-testid="export-data-button"
          >
            <Printer aria-hidden="true" /> {pending === "data" ? "Gerando…" : "Imprimir dados da solicitação"}
          </Button>
          {decided && (
            <Button
              variant="outline"
              size="lg"
              disabled={pending === "decision"}
              onClick={() => void runExport("decision", exportDecision, "Decisão")}
              data-testid="export-button"
            >
              <FileDown aria-hidden="true" /> {pending === "decision" ? "Gerando…" : "Carta de decisão"}
            </Button>
          )}
          {approved && (
            <Button
              variant="outline"
              size="lg"
              disabled={pending === "contract"}
              onClick={() => void runExport("contract", exportContract, "Contrato")}
              data-testid="contract-button"
            >
              <FileSignature aria-hidden="true" /> {pending === "contract" ? "Gerando…" : "Contrato"}
            </Button>
          )}
        </ActionBar>
      )}
    </RecordRow>
  );
}
