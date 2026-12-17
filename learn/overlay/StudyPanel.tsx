// The panel shown while studying a word or phrase from the subtitles:
// offline dictionary, Apple's on-device translation, the system voice, and
// saving the word with its context.
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  isLingoNativeAvailable,
  speak,
  stopSpeaking,
  translate,
} from "@/modules/lingo-native";
import { learnLog } from "../debug/log";
import {
  ensureDictionary,
  type LookupGroup,
  lookup,
  shortMeaning,
  useDictState,
} from "../dict/dictionary";
import { isSaved, saveWord } from "../words/store";

export type StudyContext = {
  itemId: string | null;
  title: string | null;
  /** Seconds into the item. */
  position: number;
};

type Props = {
  text: string;
  phrase: boolean;
  sentence: string;
  /** The Spanish subtitle line shown with it, if any. */
  subtitleTranslation: string;
  context: StudyContext;
  topInset: number;
  wide: boolean;
  onClose: () => void;
};

const translations = new Map<string, Promise<string>>();
const translateCached = (text: string) => {
  let p = translations.get(text);
  if (!p) {
    p = translate(text, "en", "es");
    p.catch(() => translations.delete(text));
    translations.set(text, p);
  }
  return p;
};

type Async<T> =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "done"; value: T }
  | { state: "error"; message: string };

const useAsync = <T,>(fn: (() => Promise<T>) | null, deps: unknown[]) => {
  const [result, setResult] = useState<Async<T>>({ state: "idle" });
  useEffect(() => {
    if (!fn) {
      setResult({ state: "idle" });
      return;
    }
    let cancelled = false;
    setResult({ state: "loading" });
    fn().then(
      (value) => !cancelled && setResult({ state: "done", value }),
      (e) =>
        !cancelled &&
        setResult({ state: "error", message: String(e?.message ?? e) }),
    );
    return () => {
      cancelled = true;
    };
  }, deps);
  return result;
};

const IconButton = ({
  name,
  onPress,
  color = "white",
  label,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  label: string;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityLabel={label}
    hitSlop={8}
    style={{ padding: 6 }}
  >
    <Ionicons name={name} size={24} color={color} />
  </Pressable>
);

const senseText = (s: { es?: string | string[]; en?: string }) => {
  if (Array.isArray(s.es)) return s.es.join(", ");
  return s.es ?? "";
};

const DictionaryView = ({ groups }: { groups: LookupGroup[] }) => (
  <View style={{ marginTop: 8 }}>
    {groups.slice(0, 2).map((g) => (
      <View key={g.headword} style={{ marginBottom: 6 }}>
        {g.via && (
          <Text style={{ color: "#9ca3af", fontSize: 12 }}>
            {g.via} → {g.headword}
          </Text>
        )}
        {g.entries.slice(0, 3).map((e, i) => (
          <View key={i} style={{ marginTop: 4 }}>
            <Text style={{ color: "#a78bfa", fontSize: 12 }}>
              {[e.pos, e.ipa].filter(Boolean).join(" · ")}
            </Text>
            {e.senses.slice(0, 4).map((s, j) => (
              <Text key={j} style={{ color: "white", fontSize: 15 }}>
                {"• "}
                {senseText(s)}
                {s.en ? (
                  <Text style={{ color: "#6b7280", fontSize: 12 }}>
                    {"  "}({s.en})
                  </Text>
                ) : null}
              </Text>
            ))}
          </View>
        ))}
      </View>
    ))}
  </View>
);

export const StudyPanel = ({
  text,
  phrase,
  sentence,
  subtitleTranslation,
  context,
  topInset,
  wide,
  onClose,
}: Props) => {
  const dictState = useDictState();
  const [savedId, setSavedId] = useState<number | null>(null);

  const dict = useAsync<LookupGroup[]>(
    text ? async () => lookup(await ensureDictionary(), text) : null,
    [text],
  );
  const groups = dict.state === "done" ? dict.value : [];
  const noDictHit = dict.state === "done" && groups.length === 0;

  const sentenceTr = useAsync<string>(
    isLingoNativeAvailable ? () => translateCached(sentence) : null,
    [sentence],
  );
  // The selection itself goes to Apple when the dictionary cannot explain it
  // (phrases, names, slang).
  const textTr = useAsync<string>(
    isLingoNativeAvailable && text && (phrase || noDictHit)
      ? () => translateCached(text)
      : null,
    [text, phrase, noDictHit],
  );

  useEffect(() => {
    let cancelled = false;
    setSavedId(null);
    isSaved(text, sentence)
      .then((id) => !cancelled && setSavedId(id))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text, sentence]);

  useEffect(() => () => void stopSpeaking(), []);

  const onSave = async () => {
    try {
      const firstEntry = groups[0]?.entries[0];
      const id = await saveWord({
        text,
        lemma: groups[0]?.headword ?? null,
        meaning:
          shortMeaning(groups) ??
          (textTr.state === "done" ? textTr.value : null),
        ipa: firstEntry?.ipa ?? null,
        sentence,
        sentenceTranslation:
          sentenceTr.state === "done"
            ? sentenceTr.value
            : subtitleTranslation || null,
        itemId: context.itemId,
        title: context.title,
        position: context.position,
      });
      setSavedId(id);
    } catch (e) {
      learnLog("error", "No se pudo guardar", e);
    }
  };

  return (
    <View
      style={{
        position: "absolute",
        top: 12 + topInset,
        alignSelf: "center",
        width: wide ? "94%" : "72%",
        maxHeight: wide ? "45%" : "62%",
        backgroundColor: "rgba(20,20,24,0.96)",
        borderRadius: 14,
        padding: 14,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text
          style={{ color: "white", fontSize: 24, fontWeight: "700", flex: 1 }}
          selectable
        >
          {text}
        </Text>
        <IconButton
          name='volume-high'
          label='Escuchar'
          onPress={() => void speak(text, "en-US", 0.8)}
        />
        <IconButton
          name={savedId ? "bookmark" : "bookmark-outline"}
          color={savedId ? "#facc15" : "white"}
          label='Guardar'
          onPress={() => void (savedId ? null : onSave())}
        />
        <IconButton name='close' label='Cerrar' onPress={onClose} />
      </View>

      <ScrollView style={{ flexGrow: 0 }}>
        {textTr.state === "done" && (
          <Text style={{ color: "#fde68a", fontSize: 17, marginTop: 2 }}>
            {textTr.value}
          </Text>
        )}

        {dict.state === "loading" && (
          <View style={{ flexDirection: "row", marginTop: 8 }}>
            <ActivityIndicator color='#a78bfa' />
            <Text style={{ color: "#9ca3af", marginLeft: 8 }}>
              {dictState.status === "downloading"
                ? "Descargando el diccionario (25 MB, solo la primera vez)…"
                : "Buscando…"}
            </Text>
          </View>
        )}
        {dict.state === "error" && (
          <Text style={{ color: "#fbbf24", marginTop: 8, fontSize: 13 }}>
            Sin diccionario: hace falta conexión una vez para descargarlo.
          </Text>
        )}
        {groups.length > 0 && <DictionaryView groups={groups} />}
        {noDictHit && !phrase && textTr.state !== "done" && (
          <Text style={{ color: "#9ca3af", marginTop: 8 }}>
            No está en el diccionario.
          </Text>
        )}

        <View
          style={{
            borderTopColor: "#374151",
            borderTopWidth: 1,
            marginTop: 10,
            paddingTop: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <Text
              style={{ color: "#d1d5db", fontSize: 15, flex: 1 }}
              selectable
            >
              {sentence}
            </Text>
            <IconButton
              name='play-circle-outline'
              label='Escuchar la frase'
              onPress={() => void speak(sentence, "en-US", 0.85)}
            />
          </View>
          {sentenceTr.state === "loading" && (
            <Text style={{ color: "#6b7280", fontSize: 13 }}>Traduciendo…</Text>
          )}
          {sentenceTr.state === "done" && (
            <Text style={{ color: "#fde68a", fontSize: 15, marginTop: 2 }}>
              {sentenceTr.value}
            </Text>
          )}
          {sentenceTr.state === "error" && (
            <Text style={{ color: "#fbbf24", fontSize: 12, marginTop: 2 }}>
              Traducción de Apple no disponible. Descarga inglés y español en
              Ajustes → Apps → Traducir → Idiomas descargados.
            </Text>
          )}
          {!isLingoNativeAvailable && (
            <Text style={{ color: "#6b7280", fontSize: 12, marginTop: 2 }}>
              La traducción y la voz llegan con la próxima versión nativa.
            </Text>
          )}
          {subtitleTranslation.length > 0 && (
            <Text style={{ color: "#9ca3af", fontSize: 13, marginTop: 6 }}>
              Subtítulo ES: {subtitleTranslation}
            </Text>
          )}
        </View>
      </ScrollView>

      <Pressable
        onPress={onClose}
        style={{
          marginTop: 10,
          backgroundColor: "#7c3aed",
          borderRadius: 10,
          paddingVertical: 9,
          alignItems: "center",
        }}
      >
        <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>
          Seguir viendo
        </Text>
      </Pressable>
    </View>
  );
};
