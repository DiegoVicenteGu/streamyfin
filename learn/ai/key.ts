// The user's own Claude API key, in the iPhone keychain. It never leaves the
// device except in requests to Anthropic, so each person using the app pays
// for their own explanations.
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

const KEY = "learn.anthropicApiKey";

type KeyState = { loaded: boolean; key: string | null };
let state: KeyState = { loaded: false, key: null };
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

let loading: Promise<string | null> | null = null;
export const getApiKey = (): Promise<string | null> => {
  if (state.loaded) return Promise.resolve(state.key);
  if (!loading) {
    loading = SecureStore.getItemAsync(KEY)
      .catch(() => null)
      .then((key) => {
        state = { loaded: true, key };
        emit();
        return key;
      });
  }
  return loading;
};

export const setApiKey = async (key: string) => {
  await SecureStore.setItemAsync(KEY, key);
  state = { loaded: true, key };
  emit();
};

export const clearApiKey = async () => {
  await SecureStore.deleteItemAsync(KEY);
  state = { loaded: true, key: null };
  emit();
};

/** Shows only the end of the key, as the Console does. */
export const maskKey = (key: string) => `…${key.slice(-4)}`;

export const useApiKey = (): KeyState => {
  if (!state.loaded) void getApiKey();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
};
