"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useServerAction } from "@/components/server-actions";
import { EDIT_APPLICATION_HREF } from "./my-application";

export interface ClarificationQuestion {
  id: string;
  pergunta: string;
  resposta: string | null;
  status: "aberta" | "respondida" | "resolvida";
  answered_at: string | null;
}

/** Mesmo limite da coluna `clarification_requests.resposta`. */
const MAX_ANSWER = 2000;

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function QuestionItem({
  question,
  editable,
  onAnswered,
}: {
  question: ClarificationQuestion;
  editable: boolean;
  onAnswered: (id: string, resposta: string, at: string) => void;
}) {
  const answerClarificationRequest = useServerAction("answerClarificationRequest");
  const [resposta, setResposta] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const questionId = `clarification-${question.id}-question`;
  const errorId = `clarification-${question.id}-error`;

  async function send() {
    if (!resposta.trim()) {
      setError("Escreva sua resposta antes de enviar.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const result = await answerClarificationRequest(question.id, resposta);
      if (result.success) onAnswered(question.id, resposta.trim(), result.answeredAt);
      else setError(result.error);
    } catch {
      setError("Erro de conexão ao enviar. Tente novamente.");
    } finally {
      setSending(false);
    }
  }

  if (question.status !== "aberta") {
    return (
      <li className="rounded-md border border-border bg-bg px-4 py-3" data-testid={`clarification-${question.id}`}>
        <p className="whitespace-pre-line text-sm text-fg">{question.pergunta}</p>
        {question.resposta && (
          <p className="mt-2 whitespace-pre-line text-sm text-fg">
            <span className="text-muted">Sua resposta: </span>
            {question.resposta}
          </p>
        )}
        <p className="mt-1 text-xs text-muted">
          {question.status === "resolvida"
            ? "Esclarecimento recebido pela equipe."
            : `Respondido${question.answered_at ? ` em ${formatDateTime(question.answered_at)}` : ""}. A equipe vai analisar.`}
        </p>
      </li>
    );
  }

  return (
    <li className="rounded-md border border-gold/60 bg-gold/5 px-4 py-4" data-testid={`clarification-${question.id}`}>
      <p id={questionId} className="whitespace-pre-line text-[15px] text-fg">
        {question.pergunta}
      </p>
      <label htmlFor={fieldId} className="mb-1.5 mt-4 block text-[13px] font-medium tracking-wide text-fg">
        Sua resposta
      </label>
      <textarea
        id={fieldId}
        aria-describedby={[questionId, error ? errorId : null].filter(Boolean).join(" ")}
        aria-invalid={error ? true : undefined}
        value={resposta}
        onChange={(event) => {
          setResposta(event.target.value);
          setError(null);
        }}
        maxLength={MAX_ANSWER}
        rows={4}
        className="w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-[15px] text-fg outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20"
        data-testid={`clarification-answer-${question.id}`}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending}
          className="w-full rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
          data-testid={`send-clarification-${question.id}`}
        >
          {sending ? "Enviando…" : "Enviar resposta"}
        </button>
        {editable && (
          <Link href={EDIT_APPLICATION_HREF} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
            Corrigir dados da solicitação
          </Link>
        )}
      </div>
    </li>
  );
}

/** Esclarecimentos que a equipe pediu, com a resposta de cada um. */
export function ClarificationAnswers({
  initialQuestions,
  editable,
}: {
  initialQuestions: ClarificationQuestion[];
  /** A solicitação ainda está em análise e pode ser corrigida. */
  editable: boolean;
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initialQuestions);
  if (questions.length === 0) return null;
  const open = questions.filter((question) => question.status === "aberta").length;

  return (
    <section
      aria-labelledby="clarifications-title"
      className="mt-6 rounded-xl border border-border bg-surface p-7 max-sm:p-5"
      data-testid="clarifications"
    >
      <h2 id="clarifications-title" className="font-display text-[20px] font-semibold text-fg">
        Esclarecimentos
      </h2>
      <p className="mt-1 text-[15px] text-muted">
        {open > 0
          ? "A equipe precisa entender melhor alguns pontos da sua solicitação. Responda abaixo; se algum dado estiver errado, corrija também a solicitação."
          : "Todos os esclarecimentos pedidos foram respondidos."}
      </p>
      <ul className="mt-5 space-y-3">
        {questions.map((question) => (
          <QuestionItem
            key={question.id}
            question={question}
            editable={editable}
            onAnswered={(id, resposta, at) => {
              setQuestions((current) =>
                current.map((item) => (item.id === id ? { ...item, status: "respondida", resposta, answered_at: at } : item))
              );
              // Atualiza o selo da solicitação, calculado no servidor.
              router.refresh();
            }}
          />
        ))}
      </ul>
    </section>
  );
}
