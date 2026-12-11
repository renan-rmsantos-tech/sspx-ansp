import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

/**
 * Sessão do benfeitor no autoatendimento. Cookie próprio, separado do admin e do
 * solicitante: não dá acesso a nenhuma outra área. Dura no máximo uma hora desde
 * o clique no link; depois disso é preciso pedir outro link.
 */
export interface DonorSessionData {
  email?: string;
  startedAt?: number;
}

export const DONOR_SESSION_COOKIE = "ansp-benfeitor";
export const DONOR_SESSION_MAX_AGE_S = 60 * 60;

function donorSessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET não configurado ou muito curto (mínimo 32 caracteres).");
  }
  return {
    password,
    cookieName: DONOR_SESSION_COOKIE,
    ttl: DONOR_SESSION_MAX_AGE_S,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/benfeitor",
      maxAge: DONOR_SESSION_MAX_AGE_S,
    },
  };
}

async function getDonorSession() {
  return getIronSession<DonorSessionData>(await cookies(), donorSessionOptions());
}

export async function startDonorSession(email: string, now = Date.now()) {
  const session = await getDonorSession();
  session.email = email;
  session.startedAt = now;
  await session.save();
}

export async function endDonorSession() {
  const session = await getDonorSession();
  session.destroy();
}

/**
 * E-mail da sessão ainda válida; `expired` indica que havia uma sessão vencida.
 * Sem try/catch de propósito — ver `getSessionUser` em `lib/auth/session.ts`.
 */
export async function readDonorSession(now = Date.now()): Promise<{ email: string | null; expired: boolean }> {
  const session = await getDonorSession();
  if (!session.email || !session.startedAt) return { email: null, expired: false };
  if (now - session.startedAt > DONOR_SESSION_MAX_AGE_S * 1000) return { email: null, expired: true };
  return { email: session.email, expired: false };
}
