"use client";

import Link from "next/link";

export interface MyApplicationData {
  status: "pendente" | "aprovada" | "rejeitada";
  data_envio: string;
  ano_letivo: string | null;
  alunos: Array<{ nome: string; serie: string }>;
}

const STATUS: Record<MyApplicationData["status"], { label: string; text: string; tone: string }> = {
  pendente: {
    label: "Em análise",
    text: "Sua solicitação foi recebida e está em análise pela direção da escola, que entrará em contato.",
    tone: "border-gold/50 bg-gold/10 text-fg",
  },
  aprovada: {
    label: "Aprovada",
    text: "A decisão sobre sua solicitação foi registrada. A secretaria entrará em contato com os detalhes.",
    tone: "border-success/40 bg-success/10 text-fg",
  },
  rejeitada: {
    label: "Não aprovada",
    text: "A decisão sobre sua solicitação foi registrada. A secretaria entrará em contato com os detalhes.",
    tone: "border-border bg-bg text-fg",
  },
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "long" }).format(new Date(iso));
}

/** Acompanhamento da solicitação enviada pela conta logada. */
export const EDIT_APPLICATION_HREF = "/solicitar-bolsa/minha-solicitacao/editar";

export function MyApplication({
  application,
  pendingDocuments = 0,
  pendingClarifications = 0,
}: {
  application: MyApplicationData | null;
  /** Pendências de documento ainda abertas. */
  pendingDocuments?: number;
  /** Pedidos de esclarecimento ainda sem resposta. */
  pendingClarifications?: number;
}) {
  if (!application) {
    return (
      <section className="rounded-xl border border-border bg-surface p-7 text-center max-sm:p-5" data-testid="my-application-empty">
        <h2 className="font-display text-[22px] font-semibold text-fg">Nenhuma solicitação enviada</h2>
        <p className="mx-auto mt-2 max-w-[44ch] text-[15px] text-muted">
          Esta conta ainda não enviou uma solicitação de bolsa.
        </p>
        <Link
          href="/solicitar-bolsa"
          className="mt-6 inline-block rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
        >
          Preencher solicitação
        </Link>
      </section>
    );
  }

  const status =
    application.status === "pendente" && pendingClarifications > 0
      ? {
          label: "Esclarecimento pendente",
          text:
            pendingClarifications === 1
              ? "A equipe pediu um esclarecimento sobre sua solicitação. Veja a pergunta e responda logo abaixo."
              : `A equipe pediu ${pendingClarifications} esclarecimentos sobre sua solicitação. Veja as perguntas e responda logo abaixo.`,
          tone: "border-danger/40 bg-danger/5 text-danger",
        }
      : application.status === "pendente" && pendingDocuments > 0
      ? {
          label: "Documento pendente",
          text:
            pendingDocuments === 1
              ? "A equipe pediu que você reenvie um documento. Veja o motivo e anexe o arquivo corrigido logo abaixo."
              : `A equipe pediu que você reenvie ${pendingDocuments} documentos. Veja os motivos e anexe os arquivos corrigidos logo abaixo.`,
          tone: "border-danger/40 bg-danger/5 text-danger",
        }
      : STATUS[application.status];
  return (
    <section
      aria-labelledby="my-application-title"
      className="rounded-xl border border-border bg-surface p-7 max-sm:p-5"
      data-testid="my-application"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="my-application-title" className="font-display text-[22px] font-semibold text-fg">
            Minha solicitação
          </h2>
          {application.ano_letivo && <p className="mt-1 text-sm text-muted">Ano letivo {application.ano_letivo}</p>}
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${status.tone}`} data-testid="my-application-status">
          {status.label}
        </span>
      </div>

      <p className="mt-5 text-[15px] leading-relaxed text-fg">{status.text}</p>

      <dl className="mt-6 grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Enviada em</dt>
          <dd className="mt-0.5 font-medium text-fg">{formatDate(application.data_envio)}</dd>
        </div>
        <div>
          <dt className="text-muted">{application.alunos.length === 1 ? "Aluno" : "Alunos"}</dt>
          <dd className="mt-0.5 font-medium text-fg">
            <ul>
              {application.alunos.map((aluno, index) => (
                <li key={index}>
                  {aluno.nome} <span className="font-normal text-muted">· {aluno.serie}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      {application.status === "pendente" && (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-5">
          <Link
            href={EDIT_APPLICATION_HREF}
            className="inline-block rounded-md border border-accent px-5 py-2.5 text-sm font-medium text-accent hover:bg-bg"
            data-testid="edit-application"
          >
            Editar solicitação
          </Link>
          <p className="min-w-0 flex-1 text-sm text-muted">
            Você pode corrigir qualquer dado, inclusive despesas e documentos, enquanto a solicitação estiver em análise.
          </p>
        </div>
      )}
    </section>
  );
}
