// Loads the cues of the original and translation tracks for the item playing.
import type { Api } from "@jellyfin/sdk";
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models";
import { useEffect, useState } from "react";
import { learnLog, setLearnLive } from "../debug/log";
import { getLearnSettings } from "../store/settings";
import type { Cue } from "./parse";
import {
  describeTrack,
  loadCues,
  pickTracks,
  resolveTrackUrl,
} from "./sources";

export type LearnTracks = {
  primary: Cue[] | null;
  secondary: Cue[] | null;
  status: "idle" | "loading" | "ready" | "none" | "error";
};

export const useLearnTracks = ({
  enabled,
  api,
  itemId,
  mediaSource,
  offline,
  subtitleIndex,
}: {
  enabled: boolean;
  api: Api | null | undefined;
  itemId: string | null | undefined;
  mediaSource: MediaSourceInfo | null | undefined;
  offline: boolean;
  subtitleIndex: number;
}): LearnTracks => {
  const [state, setState] = useState<LearnTracks>({
    primary: null,
    secondary: null,
    status: "idle",
  });

  const sourceKey = mediaSource?.Id ?? null;

  useEffect(() => {
    if (!enabled || !itemId || !mediaSource) {
      setState({ primary: null, secondary: null, status: "idle" });
      return;
    }
    let cancelled = false;
    const settings = getLearnSettings();
    const { primary, secondary, all } = pickTracks(mediaSource, {
      selectedIndex: subtitleIndex,
      primaryLanguages: settings.primaryLanguages,
      secondaryLanguages: settings.secondaryLanguages,
    });
    learnLog("info", "Pistas de texto", {
      offline,
      seleccionada: subtitleIndex,
      disponibles: all.map(describeTrack),
      principal: describeTrack(primary),
      secundaria: describeTrack(secondary),
    });
    setLearnLive("Pista principal", describeTrack(primary));
    setLearnLive("Pista secundaria", describeTrack(secondary));
    if (!primary) {
      learnLog(
        "warn",
        "Sin subtítulo de texto en inglés: se usan los del reproductor",
      );
      setState({ primary: null, secondary: null, status: "none" });
      return;
    }
    const ctx = {
      api,
      itemId,
      mediaSourceId: mediaSource.Id,
      offline,
    };
    const load = async (s: typeof primary | undefined) => {
      if (!s) return null;
      const choice = resolveTrackUrl(s, ctx);
      if (!choice) {
        learnLog("warn", "No hay forma de leer esta pista", {
          track: describeTrack(s),
          offline,
        });
        return null;
      }
      setLearnLive(
        s === primary ? "URL principal" : "URL secundaria",
        choice.url.replace(/api_key=[^&]+/i, "api_key=…"),
      );
      return loadCues(choice, api);
    };
    setState((prev) => ({ ...prev, status: "loading" }));
    (async () => {
      try {
        const [p, s] = await Promise.all([
          load(primary),
          load(secondary).catch((e) => {
            learnLog("warn", "Falló la pista secundaria", e);
            return null;
          }),
        ]);
        if (cancelled) return;
        setState({
          primary: p && p.length > 0 ? p : null,
          secondary: s && s.length > 0 ? s : null,
          status: p && p.length > 0 ? "ready" : "none",
        });
        setLearnLive("Estado", p && p.length > 0 ? "listo" : "sin frases");
      } catch (e) {
        if (cancelled) return;
        learnLog("error", "No se pudo cargar el subtítulo", e);
        setLearnLive("Estado", `error: ${String(e)}`);
        setState({ primary: null, secondary: null, status: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // mediaSource is a new object on every fetch; its id identifies it.
  }, [enabled, itemId, sourceKey, offline, subtitleIndex, api]);

  return state;
};
