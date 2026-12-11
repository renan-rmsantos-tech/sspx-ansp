"use client";

import { useActionState } from "react";
import { useServerAction } from "@/components/server-actions";
import type { DonorAccessFormState, DonorEnterState } from "@/lib/donor-self-service/types";
import {
  AccountAlert,
  AccountCard,
  AccountField,
  AccountLink,
  PrimaryButton,
} from "@/app/solicitar-bolsa/_components/account-ui";

const EMPTY_ACCESS: DonorAccessFormState = { error: null };
const EMPTY_ENTER: DonorEnterState = { error: null };

/** Por que a pessoa voltou à tela de pedir link. */
export type DonorAccessNotice = "session_ended" | "signed_out";

const NOTICES: Record<DonorAccessNotice, string> = {
  session_ended: "Seu acesso terminou. Peça um novo link para continuar.",
  signed_out: "Você saiu. Para voltar, peça um novo link.",
};

/** O benfeitor informa o e-mail do cadastro e recebe um link de acesso, sem senha. */
export function DonorAccessRequestForm({
  initialState = EMPTY_ACCESS,
  notice,
}: {
  initialState?: DonorAccessFormState;
  notice?: DonorAccessNotice;
}) {
  const requestDonorAccessLink = useServerAction("requestDonorAccessLink");
  const [state, formAction, pending] = useActionState(requestDonorAccessLink, initialState);

  if (state.requestedFor) {
    return (
      <AccountCard title="Confira seu e-mail" testId="donor-access-sent">
        <div role="status" className="rounded-md border border-border bg-bg px-4 py-4 text-[15px] leading-relaxed text-fg">
          <p>
            Se houver um cadastro de benfeitor com o e-mail{" "}
            <strong className="break-all">{state.requestedFor}</strong>, enviaremos um link de acesso em alguns minutos.
          </p>
          <p className="mt-2 text-muted">
            O link vale por 30 minutos e só pode ser usado uma vez. Se não encontrar a mensagem, procure também na caixa
            de spam ou lixo eletrônico.
          </p>
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          Não recebeu? <AccountLink href="/benfeitor/minha-doacao">Pedir outro link</AccountLink>
        </p>
      </AccountCard>
    );
  }

  return (
    <AccountCard
      title="Acessar minha doação"
      testId="donor-access-request"
      description={
        <p>
          Informe o e-mail usado no cadastro de benfeitor. Enviaremos um link para você consultar e atualizar sua
          contribuição e seus dados de contato. Não é preciso senha.
        </p>
      }
    >
      {notice && !state.error && <AccountAlert tone="info">{NOTICES[notice]}</AccountAlert>}
      {state.error && <AccountAlert>{state.error}</AccountAlert>}
      <form action={formAction} noValidate>
        <AccountField id="donor-access-email" name="email" type="email" label="E-mail" autoComplete="email" />
        <PrimaryButton pending={pending} pendingLabel="Enviando…">
          Receber link de acesso
        </PrimaryButton>
      </form>
      <p className="mt-6 border-t border-border pt-5 text-center text-sm text-muted">
        Ainda não é benfeitor? <AccountLink href="/seja-um-benfeitor">Seja um benfeitor</AccountLink>
      </p>
    </AccountCard>
  );
}

/**
 * Página aberta pelo link do e-mail. O acesso só é liberado no clique, para que
 * verificadores automáticos de e-mail não consumam o link ao abri-lo.
 */
export function DonorAccessEnterForm({
  token,
  initialState = EMPTY_ENTER,
}: {
  token: string;
  initialState?: DonorEnterState;
}) {
  const enterDonorSelfService = useServerAction("enterDonorSelfService");
  const [state, formAction, pending] = useActionState(enterDonorSelfService, initialState);

  if (state.error) {
    return (
      <AccountCard title="Link indisponível" testId="donor-access-invalid">
        <AccountAlert>{state.error}</AccountAlert>
        <p className="text-center text-sm text-muted">
          <AccountLink href="/benfeitor/minha-doacao">Pedir um novo link</AccountLink>
        </p>
      </AccountCard>
    );
  }

  return (
    <AccountCard
      title="Acessar minha doação"
      testId="donor-access-enter"
      description={<p>Clique no botão abaixo para ver e atualizar os dados da sua contribuição.</p>}
    >
      <form action={formAction}>
        <input type="hidden" name="token" value={token} />
        <PrimaryButton pending={pending} pendingLabel="Entrando…">
          Entrar
        </PrimaryButton>
      </form>
    </AccountCard>
  );
}
