import Link from "next/link";

/** Aviso no topo do formulário quando a família edita a solicitação já enviada. */
export function EditApplicationIntro() {
  return (
    <div className="mb-6 rounded-md border border-border bg-surface px-4 py-3 text-sm" data-testid="edit-application-intro">
      <p className="font-medium text-fg">Editar solicitação</p>
      <p className="mt-1 text-muted">
        Revise e corrija o que for preciso, inclusive despesas e documentos. Nada muda até você clicar em “Salvar
        alterações” na última etapa.{" "}
        <Link
          href="/solicitar-bolsa/minha-solicitacao"
          className="font-medium text-accent underline-offset-4 hover:underline"
        >
          Voltar sem salvar
        </Link>
      </p>
    </div>
  );
}
