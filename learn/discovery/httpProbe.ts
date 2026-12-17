// Finds Jellyfin servers on the local network over HTTP. Upstream's discovery
// is a UDP broadcast, which iOS only lets out of an app holding the multicast
// entitlement; a build signed with a free Apple ID cannot have it, so on the
// phone the broadcast finds nothing (the official app neither, without it).
// Asking every address of the phone's /24 for /System/Info/Public works with
// plain HTTP, which needs only the local network permission.

export type ProbedServer = {
  address: string;
  serverName?: string;
  serverId?: string;
  version?: string;
};

export const JELLYFIN_HTTP_PORT = 8096;
const PROBE_TIMEOUT_MS = 1200;
const CONCURRENCY = 48;

/** "192.168.0.14" → the other 253 host addresses of 192.168.0.0/24. */
export const subnetHosts = (ip: string): string[] => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return [];
  const prefix = `${m[1]}.${m[2]}.${m[3]}`;
  const self = Number(m[4]);
  const hosts: string[] = [];
  for (let i = 1; i <= 254; i++) if (i !== self) hosts.push(`${prefix}.${i}`);
  return hosts;
};

/** Only private IPv4 ranges get scanned (never a carrier or public range). */
export const isPrivateIPv4 = (ip: string): boolean =>
  /^10\./.test(ip) ||
  /^192\.168\./.test(ip) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

export const parseServerInfo = (
  address: string,
  body: unknown,
): ProbedServer | null => {
  if (!body || typeof body !== "object") return null;
  const info = body as Record<string, unknown>;
  // Any web server could answer 200; only Jellyfin's shape counts.
  if (typeof info.Id !== "string" || typeof info.Version !== "string") {
    return null;
  }
  return {
    address,
    serverName:
      typeof info.ServerName === "string" ? info.ServerName : undefined,
    serverId: info.Id,
    version: info.Version,
  };
};

type Fetch = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{
  ok: boolean;
  json: () => Promise<unknown>;
}>;

export const probeAddress = async (
  address: string,
  fetchImpl: Fetch = fetch as unknown as Fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<ProbedServer | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${address}/System/Info/Public`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return parseServerInfo(address, await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Probes every host of the /24 around `ownIp` and reports each server as soon
 * as it answers. Resolves when all probes are done or `signal` aborts.
 */
export const scanSubnet = async ({
  ownIp,
  onFound,
  signal,
  fetchImpl,
  timeoutMs,
}: {
  ownIp: string;
  onFound: (server: ProbedServer) => void;
  signal?: AbortSignal;
  fetchImpl?: Fetch;
  timeoutMs?: number;
}): Promise<number> => {
  const queue = subnetHosts(ownIp).map(
    (h) => `http://${h}:${JELLYFIN_HTTP_PORT}`,
  );
  let found = 0;
  const worker = async () => {
    while (queue.length > 0 && !signal?.aborted) {
      const address = queue.shift();
      if (!address) break;
      const server = await probeAddress(address, fetchImpl, timeoutMs);
      if (server && !signal?.aborted) {
        found++;
        onFound(server);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return found;
};
