// Hidden debug screen: live state of the learning layer and its log, with
// a button to copy everything (to paste it in a chat).
import { requireOptionalNativeModule } from "expo-modules-core";
import { Pressable, ScrollView, Text, View } from "react-native";
import { toast } from "sonner-native";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { getVersionInfo } from "@/utils/version";
import {
  clearLearnLog,
  learnLogAsText,
  useLearnLive,
  useLearnLog,
} from "../debug/log";
import { getLearnSettings } from "../store/settings";
import { LEARN_PHASE } from "../version";

const COLORS = {
  debug: "#9ca3af",
  info: "#e5e7eb",
  warn: "#fbbf24",
  error: "#f87171",
};

const Button = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    style={{
      backgroundColor: "#262626",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
    }}
  >
    <Text style={{ color: "white" }}>{title}</Text>
  </Pressable>
);

export default function LearnDebugScreen() {
  const insets = useSafeAreaInsets();
  const entries = useLearnLog();
  const live = useLearnLive();

  const copy = async () => {
    if (!requireOptionalNativeModule("ExpoClipboard")) return;
    const Clipboard = await import("expo-clipboard");
    const text = [
      `app ${getVersionInfo().display} · learn ${LEARN_PHASE}`,
      `ajustes ${JSON.stringify(getLearnSettings())}`,
      ...Object.entries(live).map(([k, v]) => `${k}: ${v}`),
      "",
      learnLogAsText(),
    ].join("\n");
    await Clipboard.setStringAsync(text);
    toast.success("Copiado");
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        padding: 12,
        paddingLeft: insets.left + 12,
        paddingRight: insets.right + 12,
        paddingBottom: insets.bottom + 20,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <Button title='Copiar todo' onPress={copy} />
        <Button title='Borrar log' onPress={clearLearnLog} />
      </View>
      <Text style={{ color: "#a78bfa", fontWeight: "700", marginBottom: 4 }}>
        Estado
      </Text>
      {Object.keys(live).length === 0 && (
        <Text style={{ color: "#9ca3af" }}>Reproduce algo para ver datos.</Text>
      )}
      {Object.entries(live).map(([k, v]) => (
        <Text key={k} style={{ color: "#e5e7eb", fontSize: 12 }} selectable>
          <Text style={{ color: "#9ca3af" }}>{k}: </Text>
          {v}
        </Text>
      ))}
      <Text
        style={{
          color: "#a78bfa",
          fontWeight: "700",
          marginTop: 16,
          marginBottom: 4,
        }}
      >
        Log ({entries.length})
      </Text>
      {[...entries].reverse().map((e, i) => (
        <Text
          key={i}
          selectable
          style={{
            color: COLORS[e.level],
            fontSize: 11,
            fontFamily: "Menlo",
            marginBottom: 4,
          }}
        >
          {new Date(e.t).toISOString().slice(11, 19)} {e.msg}
          {e.data ? `\n  ${e.data}` : ""}
        </Text>
      ))}
    </ScrollView>
  );
}
