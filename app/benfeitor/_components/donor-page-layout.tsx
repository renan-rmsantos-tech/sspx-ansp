import type { ReactNode } from "react";
import Link from "next/link";
import { SealLogo } from "@/components/ui/seal-logo";

const DEFAULT_DESCRIPTION =
  "Sua colaboração sustenta a formação católica e ajuda famílias que precisam de apoio para a educação de seus filhos.";

/** Cabeçalho e moldura das páginas públicas do benfeitor; o conteúdo entra como `children`. */
export function DonorPageLayout({
  children,
  title = "Seja um benfeitor",
  description = DEFAULT_DESCRIPTION,
}: {
  children: ReactNode;
  title?: string;
  description?: string | null;
}) {
  return (
    <div className="min-h-screen bg-bg">
      <main className="mx-auto max-w-[720px] px-4 py-8 pb-16">
        <Link href="/" className="text-sm font-medium text-accent hover:underline">
          ← Voltar à página principal
        </Link>
        <header className="my-8 text-center">
          <SealLogo size={64} className="mx-auto mb-3" />
          <p className="text-xs font-medium uppercase tracking-widest text-muted">Arca N. S. da Providência</p>
          <h1 className="mt-2 font-display text-[28px] font-semibold text-fg">{title}</h1>
          {description && <p className="mx-auto mt-3 max-w-[56ch] text-muted">{description}</p>}
        </header>
        {children}
      </main>
    </div>
  );
}
