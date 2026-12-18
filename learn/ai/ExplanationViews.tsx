// The detailed explanation from Claude and the controls that ask for it,
// shared by the study card in the player and the saved word screen.
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { Explanation } from "./prompt";
import type { ExplanationState } from "./useExplanation";

export const ExplanationView = ({
  explanation,
}: {
  explanation: Explanation;
}) => (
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

/** Spinner, offline notice, error and the button, by state. */
export const ExplanationActions = ({
  ai,
}: {
  ai: ExplanationState & { request: () => void };
}) => (
  <>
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
          {ai.state === "error" ? "Reintentar" : "Explicación detallada"}
        </Text>
      </Pressable>
    )}
  </>
);
