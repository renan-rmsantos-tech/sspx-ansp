import type { ReactNode } from "react";

/** Seção do painel do benfeitor: título, conteúdo e, opcionalmente, uma ação no canto. */
export function PanelSection({
  title,
  subtitle,
  action,
  children,
  testId,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-6 max-sm:p-5" data-testid={testId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold leading-snug text-fg">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function SummaryList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className="mt-0.5 text-[15px] font-medium text-fg">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SecondaryButton({
  onClick,
  children,
  type = "button",
}: {
  onClick?: () => void;
  children: ReactNode;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="rounded-md border border-accent px-4 py-2 text-sm font-medium text-accent transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {children}
    </button>
  );
}

export function FormActions({
  pending,
  pendingLabel,
  submitLabel,
  onCancel,
}: {
  pending: boolean;
  pendingLabel: string;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-border pt-5">
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="rounded-md px-4 py-2.5 text-sm font-medium text-muted transition-colors hover:text-fg disabled:opacity-55"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-accent px-6 py-2.5 text-sm font-medium tracking-wide text-white transition-colors hover:bg-accent/90 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </div>
  );
}

export function Notice({ tone, children }: { tone: "success" | "info" | "danger"; children: ReactNode }) {
  const tones = {
    success: "border-success/30 bg-success/5 text-fg",
    info: "border-border bg-bg text-fg",
    danger: "border-danger/30 bg-danger/5 text-danger",
  } as const;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`rounded-md border px-4 py-3 text-sm leading-relaxed ${tones[tone]}`}
    >
      {children}
    </div>
  );
}
