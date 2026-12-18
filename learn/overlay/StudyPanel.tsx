// The panel shown while studying a word or phrase from the subtitles:
// offline dictionary, Apple's on-device translation, the system voice,
// saving the word with its context, and Claude's detailed explanation.
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  View,
} from "react-native";
import {
  isLingoNativeAvailable,
  speak,
  stopSpeaking,
  translate,
} from "@/modules/lingo-native";
import type { Explanation } from "../ai/prompt";
import { useExplanation } from "../ai/useExplanation";
import { learnLog } from "../debug/log";
import {
  ensureDictionary,
  type LookupGroup,
  lookup,
  useDictState,
} from "../dict/dictionary";
import {
  type DetailSection,
  detailSections,
  firstIpa,
  headlineMeanings,
  lemmaOf,
} from "../dict/present";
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
  /** Subtitle lines just before and after, sent as context to Claude. */
  before: string;
  after: string;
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

const DetailsView = ({ sections }: { sections: DetailSection[] }) => (
  <View style={{ marginTop: 4 }}>
    {sections.map((sec) => (
      <View key={sec.title} style={{ marginTop: 6 }}>
        <Text style={{ color: "#a78bfa", fontSize: 12 }}>{sec.title}</Text>
        {sec.lines.map((line) => (
          <Text key={line} style={{ color: "#e5e7eb", fontSize: 15 }}>
            {"• "}
            {line}
          </Text>
        ))}
      </View>
    ))}
  </View>
);

const ExplanationView = ({ explanation }: { explanation: Explanation }) => (
  <View style={{ marginTop: 12 }}>
    <Text style={{ color: "#a78bfa", fontSize: 12 }}>
      Explicación detallada
    </Text>
    <Text style={{ color: "white", fontSize: 16, marginTop: 2 }} selectable>
      {explanation.meaning}
    </Text>
    {explanation.notes.length > 0 && (
      <Text style={{ color: "#d1d5db", fontSize: 14, marginTop: 6 }} selectable>
        {explanation.notes}
      </Text>
    )}
    {explanation.examples.map((ex) => (
      <View key={ex.en} style={{ marginTop: 6 }}>
        <Text style={{ color: "#e5e7eb", fontSize: 15 }} selectable>
          {"• "}
          {ex.en}
        </Text>
        <Text style={{ color: "#9ca3af", fontSize: 14, marginLeft: 12 }}>
          {ex.es}
        </Text>
      </View>
    ))}
  </View>
);

export const StudyPanel = ({
  text,
  phrase,
  sentence,
  subtitleTranslation,
  before,
  after,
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
  const headline = headlineMeanings(groups);
  const sections = detailSections(groups);
  const lemma = lemmaOf(groups);
  const ipa = firstIpa(groups);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [text]);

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

  const ai = useExplanation({
    text,
    sentence,
    before,
    after,
    title: context.title,
    position: context.position,
  });
  const scrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (ai.state === "done") scrollRef.current?.scrollToEnd({ animated: true });
  }, [ai.state]);

  const onSave = async () => {
    try {
      const firstEntry = groups[0]?.entries[0];
      const id = await saveWord({
        text,
        lemma: groups[0]?.headword ?? null,
        meaning:
          (headline.length > 0 ? headline.join(", ") : null) ??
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
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: "white", fontSize: 24, fontWeight: "700" }}
            selectable
          >
            {text}
            {ipa && !phrase ? (
              <Text
                style={{ color: "#9ca3af", fontSize: 15, fontWeight: "400" }}
              >
                {"  "}
                {ipa}
              </Text>
            ) : null}
          </Text>
          {lemma && (
            <Text style={{ color: "#9ca3af", fontSize: 13 }}>
              forma de <Text style={{ fontStyle: "italic" }}>{lemma}</Text>
            </Text>
          )}
        </View>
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

      <ScrollView ref={scrollRef} style={{ flexGrow: 0 }}>
        {headline.length > 0 && !phrase ? (
          <Text style={{ color: "#fde68a", fontSize: 19, marginTop: 4 }}>
            {headline.join(" · ")}
          </Text>
        ) : textTr.state === "done" ? (
          <Text style={{ color: "#fde68a", fontSize: 19, marginTop: 4 }}>
            {textTr.value}
          </Text>
        ) : null}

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
        {noDictHit && !phrase && textTr.state !== "done" && (
          <Text style={{ color: "#9ca3af", marginTop: 8 }}>
            No está en el diccionario.
          </Text>
        )}

        <View
          style={{
            backgroundColor: "rgba(255,255,255,0.06)",
            borderRadius: 10,
            padding: 10,
            marginTop: 10,
          }}
        >
          {sentenceTr.state === "done" && (
            <Text style={{ color: "white", fontSize: 16 }} selectable>
              {sentenceTr.value}
            </Text>
          )}
          {sentenceTr.state === "loading" && (
            <Text style={{ color: "#6b7280", fontSize: 13 }}>Traduciendo…</Text>
          )}
          {sentenceTr.state === "error" && (
            <Text style={{ color: "#fbbf24", fontSize: 12 }}>
              Traducción de Apple no disponible. Descarga inglés y español en
              Ajustes → Apps → Traducir → Idiomas descargados.
            </Text>
          )}
          {!isLingoNativeAvailable && subtitleTranslation.length === 0 && (
            <Text style={{ color: "#6b7280", fontSize: 12 }}>
              La traducción y la voz llegan con la próxima versión nativa.
            </Text>
          )}
          {sentenceTr.state !== "done" && subtitleTranslation.length > 0 && (
            <Text style={{ color: "white", fontSize: 16 }}>
              {subtitleTranslation}
            </Text>
          )}
          <Pressable
            onPress={() => void speak(sentence, "en-US", 0.85)}
            accessibilityLabel='Escuchar la frase'
            hitSlop={6}
            style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}
          >
            <Ionicons name='play-circle-outline' size={18} color='#a78bfa' />
            <Text style={{ color: "#a78bfa", fontSize: 13, marginLeft: 4 }}>
              Escuchar frase
            </Text>
          </Pressable>
        </View>

        {sections.length > 0 && (
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: 10,
            }}
          >
            <Text style={{ color: "#c4b5fd", fontSize: 14 }}>
              {expanded ? "Ocultar significados" : "Ver más significados"}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color='#c4b5fd'
              style={{ marginLeft: 4 }}
            />
          </Pressable>
        )}
        {expanded && <DetailsView sections={sections} />}
        {ai.state === "done" && (
          <ExplanationView explanation={ai.explanation} />
        )}
      </ScrollView>

      {ai.state === "loading" && (
        <View
          style={{ flexDirection: "row", alignItems: "center", marginTop: 10 }}
        >
          <ActivityIndicator color='#a78bfa' />
          <Text style={{ color: "#9ca3af", marginLeft: 8 }}>
            Preguntando a Claude…
          </Text>
        </View>
      )}
      {ai.state === "queued" && (
        <Text style={{ color: "#9ca3af", fontSize: 13, marginTop: 10 }}>
          Sin conexión: la explicación queda en cola y aparecerá aquí cuando
          vuelva la red.
        </Text>
      )}
      {ai.state === "error" && (
        <Text style={{ color: "#fbbf24", fontSize: 13, marginTop: 10 }}>
          {ai.message}
        </Text>
      )}
      {(ai.state === "idle" || (ai.state === "error" && !ai.needsKey)) && (
        <Pressable
          onPress={ai.request}
          accessibilityLabel='Explicación detallada'
          style={{
            marginTop: 10,
            borderColor: "#7c3aed",
            borderWidth: 1,
            borderRadius: 10,
            paddingVertical: 8,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#ddd6fe", fontSize: 15 }}>
            {ai.state === "error" ? "Reintentar" : "✨ Explicación detallada"}
          </Text>
        </Pressable>
      )}

      <Pressable
        onPress={onClose}
        style={{
          marginTop: 8,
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
