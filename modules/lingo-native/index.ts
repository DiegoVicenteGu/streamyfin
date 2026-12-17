import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

// Lingoflix (learning fork): Apple's on-device translation and the system
// voice. iOS only; an unlinked module (an older native build, Android, TV)
// reads as unavailable instead of taking the bundle down.

export type TranslationStatus =
  | "installed"
  | "supported"
  | "unsupported"
  | "unavailable"
  | "unknown";

type LingoNativeModule = {
  speak(text: string, language: string, rate: number): Promise<void>;
  stopSpeaking(): Promise<void>;
  translationStatus(from: string, to: string): Promise<TranslationStatus>;
  translate(text: string, from: string, to: string): Promise<string>;
};

const native: LingoNativeModule | null =
  Platform.OS === "ios" && !Platform.isTV
    ? requireOptionalNativeModule<LingoNativeModule>("LingoNative")
    : null;

export const isLingoNativeAvailable = native !== null;

export const speak = (text: string, language = "en-US", rate = 0.9) =>
  native ? native.speak(text, language, rate) : Promise.resolve();

export const stopSpeaking = () =>
  native ? native.stopSpeaking() : Promise.resolve();

export const translationStatus = (
  from: string,
  to: string,
): Promise<TranslationStatus> =>
  native ? native.translationStatus(from, to) : Promise.resolve("unavailable");

export const translate = (text: string, from = "en", to = "es") =>
  native
    ? native.translate(text, from, to)
    : Promise.reject(new Error("Traducción no disponible en esta versión"));
