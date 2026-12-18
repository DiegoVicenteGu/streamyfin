// A subtitle line with the saved word or phrase marked in it.
import { Text, type TextStyle } from "react-native";
import { highlightIn } from "./highlightText";

export const HighlightedSentence = ({
  sentence,
  text,
  style,
}: {
  sentence: string;
  text: string;
  style?: TextStyle;
}) => {
  const h = highlightIn(sentence, text);
  return (
    <Text style={[{ color: "white" }, style]} selectable>
      {h ? (
        <>
          {h.before}
          <Text style={{ color: "#facc15", fontWeight: "700" }}>{h.match}</Text>
          {h.after}
        </>
      ) : (
        sentence
      )}
    </Text>
  );
};
