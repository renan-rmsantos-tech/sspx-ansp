"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/components/server-actions";
import type { ClarificationRequestsData, ClarificationRequestView } from "../_actions/clarification-request-actions";
import { Field } from "./field";
import { Notice } from "./notice";
import { StatusPill, type Tone } from "./status-pill";

/** Mesmo limite da coluna `clarification_requests.pergunta`. */
const MAX_QUESTION = 1000;

const STATUS: Record<ClarificationRequestView["status"], { label: string; tone: Tone }> = {
  aberta: { label: "Aguardando a família", tone: "warn" },
  respondida: { label: "Respondido — conferir", tone: "accent" },
  resolvida: { label: "Encerrado", tone: "success" },
  cancelada: { label: "Cancelado", tone: "neutral" },
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function RequestRow({
  request,
  onResolve,
  onCancel,
  busy,
}: {
  request: ClarificationRequestView;
  onResolve: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const status = STATUS[request.status];
  return (
    <li className="space-y-2 py-3" data-testid={`clarification-request-${request.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 whitespace-pre-line text-sm text-fg">{request.pergunta}</p>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>
      {request.resposta && (
        <div className="rounded-md border border-border bg-bg/50 px-3 py-2 text-sm" data-testid={`clarification-answer-${request.id}`}>
          <p className="text-xs font-medium text-muted">Resposta da família</p>
          <p className="mt-1 whitespace-pre-line text-fg">{request.resposta}</p>
        </div>
      )}
      <p className="text-xs text-muted">
        Pedido em {formatDateTime(request.created_at)}
        {request.status === "aberta" &&
          (request.notified_at ? ` · família avisada em ${formatDateTime(request.notified_at)}` : " · aviso por e-mail não enviado")}
        {request.answered_at && ` · respondido em ${formatDateTime(request.answered_at)}`}
        {request.resolved_at && ` · encerrado em ${formatDateTime(request.resolved_at)}`}
      </p>
      {(request.status === "respondida" || request.status === "aberta") && (
        <div className="flex flex-wrap gap-2">
          {request.status === "respondida" && (
            <Button size="sm" onClick={onResolve} disabled={busy} data-testid={`resolve-clarification-${request.id}`}>
              Marcar como esclarecido
            </Button>
          )}
          {request.status === "aberta" && (
            <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy} data-testid={`cancel-clarification-${request.id}`}>
              Cancelar pedido
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Pedidos de esclarecimento sobre renda e despesas: a equipe escreve a
 * pergunta, a família recebe um e-mail, responde pela conta e pode corrigir a
 * solicitação enquanto ela está pendente.
 */
export function ClarificationRequests({
  applicationId,
  status,
  initialData = null,
}: {
  applicationId: string;
  /** Status da solicitação; só a pendente aceita pedidos novos. */
  status?: string;
  /** Dados já carregados (protótipos); sem eles, o painel busca no servidor. */
  initialData?: ClarificationRequestsData | null;
}) {
  const getClarificationRequests = useServerAction("getClarificationRequests");
  const createClarificationRequest = useServerAction("createClarificationRequest");
  const resendClarificationNotice = useServerAction("resendClarificationNotice");
  const resolveClarificationRequest = useServerAction("resolveClarificationRequest");
  const cancelClarificationRequest = useServerAction("cancelClarificationRequest");

  const [data, setData] = useState<ClarificationRequestsData | null>(initialData);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pergunta, setPergunta] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger" | "warn"; text: string } | null>(null);

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    getClarificationRequests(applicationId)
      .then((result) => {
        if (cancelled) return;
        if (result.success && result.data) setData(result.data);
        else setLoadError(result.success ? "Erro ao carregar os pedidos de esclarecimento." : result.error);
      })
      .catch(() => !cancelled && setLoadError("Erro ao carregar os pedidos de esclarecimento."));
    return () => {
      cancelled = true;
    };
  }, [applicationId, getClarificationRequests, initialData]);

  async function run(
    action: () => Promise<{ success: boolean; error?: string; data?: ClarificationRequestsData; emailSent?: boolean }>,
    successText: (emailSent?: boolean) => { tone: "success" | "warn"; text: string } | null
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const result = await action();
      if (result.success) {
        if (result.data) setData(result.data);
        setFeedback(successText(result.emailSent));
        return true;
      }
      setFeedback({ tone: "danger", text: result.error ?? "Não foi possível concluir a ação." });
    } catch {
      setFeedback({ tone: "danger", text: "Erro de conexão. Tente novamente." });
    } finally {
      setBusy(false);
    }
    return false;
  }

  async function submit() {
    const created = await run(
      () => createClarificationRequest(applicationId, { pergunta }),
      (emailSent) =>
        emailSent
          ? { tone: "success", text: "Pedido registrado. A família foi avisada por e-mail." }
          : { tone: "warn", text: "Pedido registrado, mas o e-mail não foi enviado. Use “Reenviar aviso por e-mail”." }
    );
    if (created) setPergunta("");
  }

  if (loadError) return <Notice tone="danger">{loadError}</Notice>;
  if (!data) return <p className="text-sm text-muted">Carregando pedidos de esclarecimento…</p>;

  const requests = data.requests;
  const hasOpen = requests.some((request) => request.status === "aberta");
  const openWithoutNotice = requests.some((request) => request.status === "aberta" && !request.notified_at);

  return (
    <section className="space-y-4 border-t border-border pt-5" aria-labelledby="clarification-requests-title" data-testid="clarification-requests">
      <div>
        <h3 id="clarification-requests-title" className="text-sm font-semibold text-fg">
          Pedidos de esclarecimento
        </h3>
        <p className="mt-1 text-sm text-muted">
          Peça à família que explique uma despesa, renda ou outro dado declarado. A família recebe um e-mail, responde
          pela conta e pode corrigir a solicitação enquanto ela estiver em análise.
        </p>
        {data.updatedByFamilyAt && (
          <p className="mt-2 text-sm text-fg" data-testid="updated-by-family">
            A família alterou a solicitação em {formatDateTime(data.updatedByFamilyAt)}. Os valores acima já são os
            atuais.
          </p>
        )}
      </div>

      {requests.length > 0 && (
        <ul className="divide-y divide-border/60">
          {requests.map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              busy={busy}
              onResolve={() =>
                void run(
                  () => resolveClarificationRequest(applicationId, request.id),
                  () => ({ tone: "success", text: "Esclarecimento encerrado." })
                )
              }
              onCancel={() =>
                void run(
                  () => cancelClarificationRequest(applicationId, request.id),
                  () => ({ tone: "success", text: "Pedido cancelado." })
                )
              }
            />
          ))}
        </ul>
      )}

      {feedback && (
        <Notice tone={feedback.tone} data-testid="clarification-feedback">
          {feedback.text}
        </Notice>
      )}

      {status !== undefined && status !== "pendente" ? null : !data.accountEmail ? (
        <Notice tone="neutral" data-testid="clarification-no-account">
          Esta solicitação foi enviada antes das contas de solicitante. Quando a família criar a conta em
          /solicitar-bolsa com o mesmo e-mail da solicitação, ela fica ligada à conta e você poderá pedir
          esclarecimentos por aqui. Até lá, fale com a família por telefone ou e-mail.
        </Notice>
      ) : (
        <div className="space-y-3 rounded-md border border-border bg-bg/50 p-4">
          <Field
            label="O que a família precisa esclarecer"
            hint={`A família lê este texto no e-mail e na conta. Até ${MAX_QUESTION} caracteres.`}
          >
            {(a11y) => (
              <Textarea
                {...a11y}
                value={pergunta}
                onChange={(event) => setPergunta(event.target.value)}
                maxLength={MAX_QUESTION}
                rows={3}
                className="bg-surface"
                placeholder="Ex.: o aluguel declarado é de R$ 2.800, mas o extrato mostra R$ 1.400 por mês. Explique a diferença ou corrija o valor."
                data-testid="clarification-question"
              />
            )}
          </Field>
          <p className="text-xs text-muted">O aviso vai para {data.accountEmail}.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="lg"
              disabled={busy || !pergunta.trim()}
              onClick={() => void submit()}
              data-testid="clarification-submit"
            >
              {busy ? "Enviando…" : "Pedir esclarecimento e avisar a família"}
            </Button>
            {hasOpen && (
              <Button
                size="lg"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => resendClarificationNotice(applicationId),
                    () => ({ tone: "success", text: "Aviso reenviado por e-mail." })
                  )
                }
                data-testid="clarification-resend"
              >
                {openWithoutNotice ? "Reenviar aviso por e-mail" : "Avisar a família de novo"}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
