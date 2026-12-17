import {
  isPrivateIPv4,
  parseServerInfo,
  probeAddress,
  scanSubnet,
  subnetHosts,
} from "./httpProbe";

describe("subnetHosts", () => {
  it("lists the /24 without the phone itself", () => {
    const hosts = subnetHosts("192.168.0.14");
    expect(hosts).toHaveLength(253);
    expect(hosts[0]).toBe("192.168.0.1");
    expect(hosts).not.toContain("192.168.0.14");
    expect(hosts).toContain("192.168.0.254");
  });
  it("rejects non IPv4", () => {
    expect(subnetHosts("fe80::1")).toEqual([]);
  });
});

describe("isPrivateIPv4", () => {
  it("accepts only private ranges", () => {
    expect(isPrivateIPv4("192.168.1.5")).toBe(true);
    expect(isPrivateIPv4("10.0.0.2")).toBe(true);
    expect(isPrivateIPv4("172.20.1.1")).toBe(true);
    expect(isPrivateIPv4("172.32.1.1")).toBe(false);
    expect(isPrivateIPv4("100.102.4.91")).toBe(false);
    expect(isPrivateIPv4("8.8.8.8")).toBe(false);
  });
});

describe("parseServerInfo", () => {
  it("accepts Jellyfin's public info and rejects other servers", () => {
    expect(
      parseServerInfo("http://a:8096", {
        ServerName: "Casa",
        Id: "abc",
        Version: "10.11.0",
        LocalAddress: "http://x",
      }),
    ).toEqual({
      address: "http://a:8096",
      serverName: "Casa",
      serverId: "abc",
      version: "10.11.0",
    });
    expect(parseServerInfo("http://a", { hello: "router" })).toBeNull();
    expect(parseServerInfo("http://a", "html")).toBeNull();
  });
});

const fakeFetch =
  (servers: Record<string, unknown>) =>
  async (url: string, { signal }: { signal: AbortSignal }) => {
    const base = url.replace("/System/Info/Public", "");
    if (base in servers) {
      return { ok: true, json: async () => servers[base] };
    }
    // Hosts that are not there never answer: wait for the abort.
    return new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
  };

describe("probe and scan", () => {
  it("probeAddress gives up after the timeout", async () => {
    await expect(
      probeAddress("http://192.168.0.9:8096", fakeFetch({}), 20),
    ).resolves.toBeNull();
  });

  it("scanSubnet reports the servers that answer", async () => {
    const found: string[] = [];
    const n = await scanSubnet({
      ownIp: "192.168.0.14",
      onFound: (s) => found.push(`${s.address} ${s.serverName}`),
      fetchImpl: fakeFetch({
        "http://192.168.0.13:8096": {
          Id: "x",
          Version: "10.11",
          ServerName: "PC",
        },
        "http://192.168.0.1:8096": { router: true },
      }),
      timeoutMs: 20,
    });
    expect(n).toBe(1);
    expect(found).toEqual(["http://192.168.0.13:8096 PC"]);
  });
});
