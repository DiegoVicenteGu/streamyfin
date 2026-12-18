// Review session: each card shows the line with the word marked; after
// "Mostrar", its meaning. "Otra vez" puts it back at the end of this
// session, "La sabía" spaces it out (see ../review/schedule).
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { speak } from "@/modules/lingo-native";
import { parseExplanation } from "../ai/prompt";
import { learnLog } from "../debug/log";
import { HighlightedSentence } from "../review/HighlightedSentence";
import {
  describeDue,
  type Grade,
  NEW_PER_SESSION,
  nextReview,
} from "../review/schedule";
import { dueWords, type SavedWord, saveReview } from "../words/store";

const explanationMeaning = (raw: string | null) => {
  if (!raw) return null;
  try {
    return parseExplanation(raw).meaning;
  } catch {
    return null;
  }
};

const GradeButton = ({
  label,
  hint,
  color,
  onPress,
}: {
  label: string;
  hint: string;
  color: string;
  onPress: () => void;
}) => (
  <Pressable
    onPress={onPress}
    style={{
      flex: 1,
      backgroundColor: color,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: "center",
    }}
  >
    <Text style={{ color: "white", fontSize: 17, fontWeight: "600" }}>
      {label}
    </Text>
    <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 12 }}>
      {hint}
    </Text>
  </Pressable>
);

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<SavedWord[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);

  useEffect(() => {
    dueWords(Date.now(), NEW_PER_SESSION)
      .then(setQueue)
      .catch((e) => {
        learnLog("error", "No se pudo cargar el repaso", e);
        setQueue([]);
      });
  }, []);

  if (queue === null) return null;

  const word = queue[0];
  const padding = {
    paddingLeft: insets.left + 20,
    paddingRight: insets.right + 20,
    paddingBottom: insets.bottom + 20,
  };

  if (!word) {
    return (
      <View style={{ flex: 1, justifyContent: "center", ...padding }}>
        <Text
          style={{
            color: "white",
            fontSize: 22,
            fontWeight: "700",
            textAlign: "center",
          }}
        >
          {reviewed > 0 ? "¡Hecho por hoy!" : "Nada que repasar ahora"}
        </Text>
        {reviewed > 0 && (
          <Text style={{ color: "#a3a3a3", textAlign: "center", marginTop: 6 }}>
            Has repasado {reviewed} {reviewed === 1 ? "tarjeta" : "tarjetas"}.
          </Text>
        )}
        <Pressable
          onPress={() => router.back()}
          style={{
            marginTop: 24,
            backgroundColor: "#7c3aed",
            borderRadius: 12,
            paddingVertical: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "white", fontSize: 17 }}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  const now = Date.now();
  const after = (grade: Grade) => nextReview(word, grade, now);

  const grade = (g: Grade) => {
    const next = after(g);
    void saveReview(word.id, next).catch((e) =>
      learnLog("error", "No se pudo guardar el repaso", e),
    );
    setReviewed((n) => n + 1);
    setRevealed(false);
    setQueue((q) => {
      const rest = (q ?? []).slice(1);
      return g === "again" ? [...rest, { ...word, ...next }] : rest;
    });
  };

  const extra = explanationMeaning(word.explanation);

  return (
    <View style={{ flex: 1, ...padding }}>
      <ScrollView
        contentInsetAdjustmentBehavior='automatic'
        contentContainerStyle={{ paddingTop: 16 }}
      >
        <Text style={{ color: "#737373", fontSize: 13 }}>
          {queue.length === 1 ? "Última" : `Quedan ${queue.length}`}
        </Text>
        <Text
          style={{
            color: "white",
            fontSize: 30,
            fontWeight: "700",
            marginTop: 8,
          }}
        >
          {word.text}
        </Text>
        <HighlightedSentence
          sentence={word.sentence}
          text={word.text}
          style={{ fontSize: 18, marginTop: 12, lineHeight: 26 }}
        />
        {word.title ? (
          <Text style={{ color: "#737373", fontSize: 13, marginTop: 6 }}>
            {word.title}
          </Text>
        ) : null}
        <Pressable
          onPress={() => void speak(word.sentence, "en-US", 0.85)}
          style={{ marginTop: 10, alignSelf: "flex-start", paddingVertical: 6 }}
        >
          <Text style={{ color: "#a78bfa", fontSize: 15 }}>Escuchar frase</Text>
        </Pressable>

        {revealed && (
          <View
            style={{
              marginTop: 16,
              borderTopWidth: 1,
              borderTopColor: "#262626",
              paddingTop: 16,
            }}
          >
            {word.ipa ? (
              <Text style={{ color: "#a3a3a3", fontSize: 15 }}>{word.ipa}</Text>
            ) : null}
            <Text style={{ color: "white", fontSize: 20, marginTop: 4 }}>
              {word.meaning || extra || "Sin significado guardado"}
            </Text>
            {extra && word.meaning ? (
              <Text style={{ color: "#d4d4d4", fontSize: 15, marginTop: 8 }}>
                {extra}
              </Text>
            ) : null}
            {word.sentenceTranslation ? (
              <Text style={{ color: "#a3a3a3", fontSize: 15, marginTop: 10 }}>
                {word.sentenceTranslation}
              </Text>
            ) : null}
          </View>
        )}
      </ScrollView>

      {revealed ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <GradeButton
            label='Otra vez'
            hint='en unos minutos'
            color='#b91c1c'
            onPress={() => grade("again")}
          />
          <GradeButton
            label='La sabía'
            hint={describeDue(after("good").dueAt, now)}
            color='#15803d'
            onPress={() => grade("good")}
          />
        </View>
      ) : (
        <Pressable
          onPress={() => setRevealed(true)}
          style={{
            backgroundColor: "#7c3aed",
            borderRadius: 12,
            paddingVertical: 14,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "white", fontSize: 17, fontWeight: "600" }}>
            Mostrar significado
          </Text>
        </Pressable>
      )}
    </View>
  );
}
