// Keeps the saved words the same on every device the user signs in to with
// the same Jellyfin account. The shared copy lives in the user's display
// preferences on the server (client "lingoflix"), which any Jellyfin user
// may write, so nothing new has to run at home.
//
// A sync runs when the app starts or comes back to the front, when the
// network returns, when the signed-in user changes, and shortly after a word
// is saved, deleted or reviewed. Offline it just fails and the next one
// catches up.

import { getDisplayPreferenceApi } from "@jellyfin/sdk/lib/utils/api";
import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { apiAtom, userAtom } from "@/utils/atoms/api";
import { store } from "@/utils/store";
import { learnLog, setLearnLive } from "../debug/log";
import { applySyncDoc, localSyncDoc, onLocalWordEdit } from "../words/store";
import { mergeDocs, parseDoc, sameDoc } from "./merge";

const PREFS_ID = "lingoflix";
const CLIENT = "lingoflix";
const KEY = "words.v1";
/** Edits within this window go up together. */
const DEBOUNCE_MS = 2000;

let running: Promise<void> | null = null;
let again = false;

const syncOnce = async () => {
  const api = store.get(apiAtom);
  const user = store.get(userAtom);
  if (!api || !user?.Id) return;
  const prefsApi = getDisplayPreferenceApi(api);
  const started = Date.now();
  const { data: prefs } = await prefsApi.getDisplayPreferences({
    displayPreferencesId: PREFS_ID,
    client: CLIENT,
    userId: user.Id,
  });
  const remote = parseDoc(prefs.CustomPrefs?.[KEY]);
  const local = await localSyncDoc();
  const merged = mergeDocs(remote, local, Date.now());
  const applied = await applySyncDoc(merged);
  const upload = !sameDoc(merged, remote);
  if (upload) {
    await prefsApi.updateDisplayPreferences({
      displayPreferencesId: PREFS_ID,
      client: CLIENT,
      userId: user.Id,
      displayPreferencesDto: {
        ...prefs,
        Client: CLIENT,
        CustomPrefs: { ...prefs.CustomPrefs, [KEY]: JSON.stringify(merged) },
      },
    });
  }
  const summary = {
    words: merged.words.length,
    fromServer: applied,
    uploaded: upload,
    ms: Date.now() - started,
  };
  learnLog("info", "Palabras sincronizadas", summary);
  setLearnLive(
    "Sincronización",
    `${new Date().toLocaleTimeString()} · ${merged.words.length} palabras`,
  );
};

/** Runs a sync now, or once more right after the one already running. */
export const syncWords = (): Promise<void> => {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } catch (e) {
      learnLog("warn", "No se pudieron sincronizar las palabras", e);
      setLearnLive("Sincronización", `error: ${String(e)}`);
    } finally {
      running = null;
    }
  })();
  return running;
};

let timer: ReturnType<typeof setTimeout> | null = null;
export const requestWordSync = () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncWords();
  }, DEBOUNCE_MS);
};

let started = false;
/** Idempotent; called once from the root layout. */
export const startWordSync = () => {
  if (started) return;
  started = true;
  onLocalWordEdit(requestWordSync);
  store.sub(userAtom, requestWordSync);
  store.sub(apiAtom, requestWordSync);
  AppState.addEventListener("change", (s) => {
    if (s === "active") requestWordSync();
  });
  let wasConnected: boolean | null = null;
  NetInfo.addEventListener((s) => {
    const connected = s.isConnected === true;
    if (connected && wasConnected === false) requestWordSync();
    wasConnected = connected;
  });
  requestWordSync();
};
