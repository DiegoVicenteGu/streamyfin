// Saved words and phrases: search, open one, long-press to delete, and the
// way into the review session.
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { describeDue } from "../review/schedule";
import { useDueCount } from "../review/useDueCount";
import { syncWords } from "../sync/sync";
import {
  deleteWord,
  listWords,
  type SavedWord,
  useSavedWordsVersion,
} from "../words/store";
import { REVIEW_ROUTE, wordRoute } from "./routes";

const fold = (s: string) => s.replace(/’/g, "'").toLowerCase();

export const confirmDelete = (word: SavedWord, after?: () => void) =>
  Alert.alert(`¿Borrar «${word.text}»?`, "Se pierde también su repaso.", [
    { text: "Cancelar", style: "cancel" },
    {
      text: "Borrar",
      style: "destructive",
      onPress: () => {
        void deleteWord(word.id).then(after);
      },
    },
  ]);

export default function WordsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const version = useSavedWordsVersion();
  const due = useDueCount();
  const [words, setWords] = useState<SavedWord[] | null>(null);
  const [query, setQuery] = useState("");

  // Words saved on the TV show up as soon as the list opens.
  useEffect(() => {
    void syncWords();
  }, []);

  useEffect(() => {
    let cancelled = false;
    listWords()
      .then((w) => !cancelled && setWords(w))
      .catch(() => !cancelled && setWords([]));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    if (!words || !q) return words ?? [];
    return words.filter(
      (w) =>
        fold(w.text).includes(q) ||
        fold(w.meaning ?? "").includes(q) ||
        fold(w.sentence).includes(q),
    );
  }, [words, query]);

  const now = Date.now();

  return (
    <FlatList
      data={shown}
      keyExtractor={(w) => String(w.id)}
      contentInsetAdjustmentBehavior='automatic'
      keyboardDismissMode='on-drag'
      contentContainerStyle={{
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
        paddingBottom: insets.bottom + 24,
      }}
      ListHeaderComponent={
        <View style={{ paddingTop: 12, gap: 12, marginBottom: 12 }}>
          <Pressable
            disabled={!due}
            onPress={() => router.push(REVIEW_ROUTE)}
            style={{
              backgroundColor: due ? "#7c3aed" : "#262626",
              borderRadius: 12,
              paddingVertical: 14,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 17, fontWeight: "600" }}>
              {due
                ? `Repasar · ${due} ${due === 1 ? "palabra" : "palabras"}`
                : "Nada que repasar ahora"}
            </Text>
          </Pressable>
          {words && words.length > 0 && (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder='Buscar'
              placeholderTextColor='#737373'
              autoCapitalize='none'
              autoCorrect={false}
              clearButtonMode='while-editing'
              style={{
                backgroundColor: "#262626",
                color: "white",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 16,
              }}
            />
          )}
        </View>
      }
      ListEmptyComponent={
        words === null ? undefined : (
          <Text
            style={{ color: "#a3a3a3", textAlign: "center", marginTop: 24 }}
          >
            {words.length === 0
              ? "Aún no has guardado palabras. En el reproductor, toca una palabra y pulsa Guardar."
              : "Ninguna coincide."}
          </Text>
        )
      }
      ItemSeparatorComponent={() => (
        <View style={{ height: 1, backgroundColor: "#262626" }} />
      )}
      renderItem={({ item: w }) => (
        <Pressable
          onPress={() => router.push(wordRoute(w.id))}
          onLongPress={() => confirmDelete(w)}
          style={{ paddingVertical: 10 }}
        >
          <View style={{ flexDirection: "row", alignItems: "baseline" }}>
            <Text
              style={{ color: "white", fontSize: 17, fontWeight: "600" }}
              numberOfLines={1}
            >
              {w.text}
            </Text>
            {w.meaning ? (
              <Text
                style={{
                  color: "#d4d4d4",
                  fontSize: 15,
                  marginLeft: 8,
                  flex: 1,
                }}
                numberOfLines={1}
              >
                {w.meaning}
              </Text>
            ) : null}
          </View>
          <Text style={{ color: "#a3a3a3", fontSize: 13, marginTop: 2 }}>
            {[w.title, describeDue(w.dueAt, now)].filter(Boolean).join(" · ")}
          </Text>
        </Pressable>
      )}
    />
  );
}
