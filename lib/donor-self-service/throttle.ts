/**
 * Limites em memória do autoatendimento do benfeitor. O app roda numa única
 * instância (ver `lib/auth/throttle.ts`); reiniciar o container zera os contadores.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_LINK_REQUESTS_PER_IP = 10;

const requests = new Map<string, number[]>();

/** Um IP pede no máximo 10 links a cada 15 minutos. Devolve true quando pode pedir. */
export function allowDonorLinkRequest(ip: string, now = Date.now()): boolean {
  const recent = (requests.get(ip) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= MAX_LINK_REQUESTS_PER_IP) {
    requests.set(ip, recent);
    return false;
  }
  recent.push(now);
  requests.set(ip, recent);
  if (requests.size > 5000) {
    for (const [key, times] of requests) if (times.every((at) => now - at >= WINDOW_MS)) requests.delete(key);
  }
  return true;
}

/** Só para os testes. */
export function resetDonorLinkRequests(): void {
  requests.clear();
}
