// Drop-in for upstream's useJellyfinDiscovery: runs its UDP broadcast and,
// alongside, the HTTP scan of the local /24, and merges what both find.
import NetInfo from "@react-native-community/netinfo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useJellyfinDiscovery } from "@/hooks/useJellyfinDiscovery";
import { learnLog } from "../debug/log";
import { isPrivateIPv4, type ProbedServer, scanSubnet } from "./httpProbe";

type Server = {
  address: string;
  port: number;
  serverId?: string;
  serverName?: string;
};

export const useLearnDiscovery = () => {
  const udp = useJellyfinDiscovery();
  const [httpServers, setHttpServers] = useState<ProbedServer[]>([]);
  const [scanning, setScanning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const startDiscovery = useCallback(() => {
    udp.startDiscovery();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setHttpServers([]);
    setScanning(true);
    const started = Date.now();
    (async () => {
      // WiFi first; a TV on a cable answers through the active connection.
      const localIp = (state: Awaited<ReturnType<typeof NetInfo.fetch>>) =>
        state.type === "wifi" || state.type === "ethernet"
          ? (state.details as { ipAddress?: string | null } | null)?.ipAddress
          : null;
      let state = await NetInfo.fetch("wifi");
      let ip = localIp(state);
      if (!ip) {
        state = await NetInfo.fetch();
        ip = localIp(state);
      }
      if (!ip || !isPrivateIPv4(ip)) {
        learnLog("warn", "Búsqueda HTTP: sin IP de red local", {
          type: state.type,
          ip,
        });
        return;
      }
      learnLog("info", "Búsqueda HTTP de servidores", { ip });
      const found = await scanSubnet({
        ownIp: ip,
        signal: controller.signal,
        onFound: (server) => {
          learnLog("info", "Servidor encontrado", server);
          setHttpServers((prev) =>
            prev.some((s) => s.address === server.address)
              ? prev
              : [...prev, server],
          );
        },
      });
      learnLog("info", "Búsqueda HTTP terminada", {
        found,
        ms: Date.now() - started,
      });
    })()
      .catch((e) => learnLog("error", "Búsqueda HTTP falló", e))
      .finally(() => {
        if (abortRef.current === controller) setScanning(false);
      });
  }, [udp.startDiscovery]);

  const servers = useMemo<Server[]>(() => {
    const out: Server[] = [...udp.servers];
    for (const s of httpServers) {
      const dup = out.some(
        (o) =>
          o.address === s.address ||
          (s.serverId !== undefined && o.serverId === s.serverId),
      );
      if (!dup) {
        out.push({
          address: s.address,
          port: 8096,
          serverId: s.serverId,
          serverName: s.serverName,
        });
      }
    }
    return out;
  }, [udp.servers, httpServers]);

  return {
    servers,
    isSearching: udp.isSearching || scanning,
    startDiscovery,
  };
};
