import { createHash, randomBytes } from "crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { donorAccessTokens } from "@/lib/db/schema";

/** Validade do link de acesso enviado por e-mail. */
export const DONOR_ACCESS_TOKEN_TTL_MS = 30 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cria um link de uso único para o e-mail e devolve o token em claro (só vai no e-mail). */
export async function issueDonorAccessToken(email: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(donorAccessTokens).values({
    email,
    token_hash: hashToken(token),
    expires_at: new Date(now.getTime() + DONOR_ACCESS_TOKEN_TTL_MS).toISOString(),
  });
  return token;
}

/**
 * Consome o token numa única escrita condicional, para que dois cliques não usem
 * o mesmo link. Devolve o e-mail dono do link, ou null.
 */
export async function consumeDonorAccessToken(token: string, now = new Date()): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const at = now.toISOString();
  const [row] = await db
    .update(donorAccessTokens)
    .set({ used_at: at })
    .where(
      and(
        eq(donorAccessTokens.token_hash, hashToken(token)),
        isNull(donorAccessTokens.used_at),
        gt(donorAccessTokens.expires_at, at)
      )
    )
    .returning({ email: donorAccessTokens.email });
  return row?.email ?? null;
}
