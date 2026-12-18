// The study card on Android TV: what the chosen word means and a button to
// save it for review on the phone. No translation, voice or explanation
// from Claude here: those need the phone's system services and API key.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View, type ViewInstance } from "react-native";
import { TVButton } from "@/components/tv";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";
import { learnLog } from "../debug/log";
import {
  ensureDictionary,
  type LookupGroup,
  lookup,
  useDictState,
} from "../dict/dictionary";
import { firstIpa, headlineMeanings, lemmaOf } from "../dict/present";
import { isSaved, saveWord } from "../words/store";
import type { StudyContext } from "./StudyPanel";

/** The OK that opened the card must not also press its first button. */
const OPEN_GUARD_MS = 400;

type Props = {
  text: string;
  phrase: boolean;
  sentence: string;
  context: StudyContext;
  onClose: () => void;
};

type Lookup =
  | { state: "loading" }
  | { state: "done"; groups: LookupGroup[] }
  | { state: "error" };

export const TVStudyCard = ({
  text,
  phrase,
  sentence,
  context,
  onClose,
}: Props) => {
  const typography = useScaledTVTypography();
  const dictState = useDictState();
  const [dict, setDict] = useState<Lookup>({ state: "loading" });
  const [savedId, setSavedId] = useState<number | null>(null);
  const openedAt = useRef(Date.now());

  // Drawn over the player, the card's preferred focus is not honoured: the
  // focus stays where the hidden controls left it until asked by hand.
  const saveRef = useRef<ViewInstance | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => requestTVFocus(saveRef.current), 150);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setDict({ state: "loading" });
    ensureDictionary()
      .then((db) => lookup(db, text))
      .then(
        (groups) => !cancelled && setDict({ state: "done", groups }),
        () => !cancelled && setDict({ state: "error" }),
      );
    isSaved(text, sentence)
      .then((id) => !cancelled && setSavedId(id))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text, sentence]);

  const groups = dict.state === "done" ? dict.groups : [];
  const headline = headlineMeanings(groups);
  const lemma = lemmaOf(groups);
  const ipa = firstIpa(groups);
  const guarded = (fn: () => void) => () => {
    if (Date.now() - openedAt.current < OPEN_GUARD_MS) return;
    fn();
  };

  const onSave = async () => {
    if (savedId) return;
    try {
      const id = await saveWord({
        text,
        lemma: groups[0]?.headword ?? null,
        meaning: headline.length > 0 ? headline.join(", ") : null,
        ipa: groups[0]?.entries[0]?.ipa ?? null,
        sentence,
        sentenceTranslation: null,
        itemId: context.itemId,
        title: context.title,
        position: context.position,
      });
      setSavedId(id);
    } catch (e) {
      learnLog("error", "No se pudo guardar", e);
    }
  };

  const muted = "#9ca3af";
  return (
    <View
      style={{
        position: "absolute",
        top: scaleSize(60),
        alignSelf: "center",
        width: "62%",
        backgroundColor: "rgba(20,20,24,0.96)",
        borderRadius: scaleSize(24),
        padding: scaleSize(36),
      }}
    >
      <Text
        style={{
          color: "white",
          fontSize: typography.title,
          fontWeight: "700",
        }}
      >
        {text}
        {ipa && !phrase ? (
          <Text style={{ color: muted, fontSize: typography.callout }}>
            {"  "}
            {ipa}
          </Text>
        ) : null}
      </Text>
      {lemma && (
        <Text style={{ color: muted, fontSize: typography.callout }}>
          forma de {lemma}
        </Text>
      )}

      {dict.state === "loading" ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginTop: scaleSize(16),
          }}
        >
          <ActivityIndicator color='#a78bfa' />
          <Text
            style={{
              color: muted,
              fontSize: typography.callout,
              marginLeft: scaleSize(12),
            }}
          >
            {dictState.status === "downloading"
              ? "Descargando el diccionario (25 MB, solo la primera vez)…"
              : "Buscando…"}
          </Text>
        </View>
      ) : dict.state === "error" ? (
        <Text
          style={{
            color: "#fbbf24",
            fontSize: typography.callout,
            marginTop: scaleSize(16),
          }}
        >
          Sin diccionario: hace falta conexión una vez para descargarlo.
        </Text>
      ) : headline.length > 0 ? (
        <Text
          style={{
            color: "#fde68a",
            fontSize: typography.heading,
            marginTop: scaleSize(12),
          }}
        >
          {headline.join(" · ")}
        </Text>
      ) : (
        <Text
          style={{
            color: muted,
            fontSize: typography.callout,
            marginTop: scaleSize(12),
          }}
        >
          {phrase
            ? "Guárdala y pide la explicación detallada en el móvil."
            : "No está en el diccionario."}
        </Text>
      )}

      <Text
        style={{
          color: "#e5e7eb",
          fontSize: typography.callout,
          marginTop: scaleSize(20),
          fontStyle: "italic",
        }}
      >
        {sentence}
      </Text>

      <View
        style={{
          flexDirection: "row",
          gap: scaleSize(20),
          marginTop: scaleSize(28),
        }}
      >
        <TVButton
          variant='glass'
          hasTVPreferredFocus
          refSetter={(r) => {
            saveRef.current = r;
          }}
          onPress={guarded(() => void onSave())}
        >
          <Text
            style={{
              color: savedId ? "#facc15" : "white",
              fontSize: typography.callout,
              fontWeight: "600",
            }}
          >
            {savedId ? "Guardada · repásala en el móvil" : "Guardar"}
          </Text>
        </TVButton>
        <TVButton variant='glass' onPress={guarded(onClose)}>
          <Text
            style={{
              color: "white",
              fontSize: typography.callout,
              fontWeight: "600",
            }}
          >
            Seguir viendo
          </Text>
        </TVButton>
      </View>
    </View>
  );
};
