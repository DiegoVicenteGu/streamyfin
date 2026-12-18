// One saved word: meaning, the line it came from, Claude's explanation, its
// voice, and a jump back to that moment of the video.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import useRouter from "@/hooks/useAppRouter";
import { usePlayMedia } from "@/hooks/usePlayMedia";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { speak } from "@/modules/lingo-native";
import { ExplanationActions, ExplanationView } from "../ai/ExplanationViews";
import { useExplanation } from "../ai/useExplanation";
import { HighlightedSentence } from "../review/HighlightedSentence";
import { describeDue } from "../review/schedule";
import { getWord, type SavedWord, useSavedWordsVersion } from "../words/store";
import { confirmDelete } from "./WordsScreen";

/** Seconds of the video played before the line, to hear it come. */
const LEAD_IN_S = 2;

export const formatPosition = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

const Button = ({
  label,
  onPress,
  color = "#262626",
}: {
  label: string;
  onPress: () => void;
  color?: string;
}) => (
  <Pressable
    onPress={onPress}
    style={{
      flex: 1,
      backgroundColor: color,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: "center",
    }}
  >
    <Text style={{ color: "white", fontSize: 15 }}>{label}</Text>
  </Pressable>
);

const Explained = ({ word }: { word: SavedWord }) => {
  const ai = useExplanation({
    text: word.text,
    sentence: word.sentence,
    before: "",
    after: "",
    title: word.title,
    position: word.position ?? 0,
  });
  return (
    <>
      {ai.state === "done" && <ExplanationView explanation={ai.explanation} />}
      <ExplanationActions ai={ai} />
    </>
  );
};

export default function WordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const playMedia = usePlayMedia();
  const version = useSavedWordsVersion();
  const [word, setWord] = useState<SavedWord | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    getWord(Number(id))
      .then((w) => !cancelled && setWord(w))
      .catch(() => !cancelled && setWord(null));
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  if (word === undefined) return null;
  if (word === null) {
    return (
      <Text style={{ color: "#a3a3a3", textAlign: "center", marginTop: 120 }}>
        Esta palabra ya no está guardada.
      </Text>
    );
  }

  const canPlay = word.itemId !== null && word.position !== null;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingTop: 12,
        paddingBottom: insets.bottom + 32,
      }}
    >
      <Text
        style={{ color: "white", fontSize: 28, fontWeight: "700" }}
        selectable
      >
        {word.text}
      </Text>
      {(word.ipa || (word.lemma && word.lemma !== word.text)) && (
        <Text style={{ color: "#a3a3a3", fontSize: 15, marginTop: 2 }}>
          {[
            word.ipa,
            word.lemma && word.lemma !== word.text
              ? `forma de ${word.lemma}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      )}
      {word.meaning ? (
        <Text
          style={{ color: "#e5e5e5", fontSize: 18, marginTop: 8 }}
          selectable
        >
          {word.meaning}
        </Text>
      ) : null}

      <View
        style={{
          marginTop: 16,
          backgroundColor: "#171717",
          borderRadius: 12,
          padding: 12,
        }}
      >
        <HighlightedSentence
          sentence={word.sentence}
          text={word.text}
          style={{ fontSize: 17 }}
        />
        {word.sentenceTranslation ? (
          <Text
            style={{ color: "#a3a3a3", fontSize: 15, marginTop: 6 }}
            selectable
          >
            {word.sentenceTranslation}
          </Text>
        ) : null}
        {word.title ? (
          <Text style={{ color: "#737373", fontSize: 13, marginTop: 8 }}>
            {word.title}
            {word.position !== null
              ? ` · ${formatPosition(word.position)}`
              : ""}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Button
          label='Escuchar palabra'
          onPress={() => void speak(word.text, "en-US", 0.8)}
        />
        <Button
          label='Escuchar frase'
          onPress={() => void speak(word.sentence, "en-US", 0.85)}
        />
      </View>
      {canPlay && (
        <View style={{ flexDirection: "row", marginTop: 8 }}>
          <Button
            label='Ver en el vídeo'
            color='#7c3aed'
            onPress={() =>
              void playMedia({
                itemId: word.itemId as string,
                offline: false,
                playbackPositionTicks: Math.round(
                  Math.max(0, (word.position as number) - LEAD_IN_S) * 1e7,
                ),
              })
            }
          />
        </View>
      )}

      <Explained word={word} />

      <Text style={{ color: "#737373", fontSize: 13, marginTop: 20 }}>
        Repaso: {describeDue(word.dueAt, Date.now())}
        {word.reps > 0
          ? ` · acertada ${word.reps} ${word.reps === 1 ? "vez" : "veces"} seguidas`
          : ""}
      </Text>
      <Pressable
        onPress={() => confirmDelete(word, () => router.back())}
        style={{ marginTop: 16, alignItems: "center", paddingVertical: 10 }}
      >
        <Text style={{ color: "#f87171", fontSize: 16 }}>Borrar palabra</Text>
      </Pressable>
    </ScrollView>
  );
}
