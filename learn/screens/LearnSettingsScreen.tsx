// Settings → Modo aprendizaje. Tapping the version row 7 times opens the
// hidden debug screen.
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { SettingSwitch } from "@/components/common/SettingSwitch";
import { Text } from "@/components/common/Text";
import { ListGroup } from "@/components/list/ListGroup";
import { ListItem } from "@/components/list/ListItem";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import {
  getActiveVideoPlayer,
  useSettings,
  VideoPlayer,
} from "@/utils/atoms/settings";
import { ensureDictionary, useDictState } from "../dict/dictionary";
import { updateLearnSettings, useLearnSettings } from "../store/settings";
import { LEARN_PHASE } from "../version";
import { countWords, useSavedWordsVersion } from "../words/store";

export const LEARN_SETTINGS_ROUTE = "/settings/learn/page";
export const LEARN_DEBUG_ROUTE = "/settings/learn/debug";

const FONT_SIZES = [18, 20, 22, 24, 28, 32];

export default function LearnSettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const learn = useLearnSettings();
  const { settings, updateSettings } = useSettings();
  const taps = useRef({ n: 0, at: 0 });
  const classic = getActiveVideoPlayer(settings) === VideoPlayer.MPV;
  const dict = useDictState();
  const wordsVersion = useSavedWordsVersion();
  const [wordCount, setWordCount] = useState<number | null>(null);
  useEffect(() => {
    countWords()
      .then(setWordCount)
      .catch(() => setWordCount(null));
  }, [wordsVersion]);

  const dictLabel =
    dict.status === "ready"
      ? "Descargado"
      : dict.status === "downloading"
        ? "Descargando…"
        : dict.status === "error"
          ? "Error, toca para reintentar"
          : "Toca para descargar (25 MB)";

  const onVersionTap = () => {
    const now = Date.now();
    taps.current =
      now - taps.current.at < 1500
        ? { n: taps.current.n + 1, at: now }
        : { n: 1, at: now };
    if (taps.current.n >= 7) {
      taps.current = { n: 0, at: 0 };
      router.push(LEARN_DEBUG_ROUTE);
    }
  };

  const nextFont = () => {
    const i = FONT_SIZES.indexOf(learn.fontSize);
    updateLearnSettings({ fontSize: FONT_SIZES[(i + 1) % FONT_SIZES.length] });
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: insets.bottom + 20,
      }}
    >
      <View className='p-4 flex flex-col gap-y-4'>
        <ListGroup title='Subtítulos interactivos'>
          <ListItem
            title='Modo aprendizaje'
            subtitle='Subtítulos en inglés que se pueden tocar'
          >
            <SettingSwitch
              value={learn.enabled}
              onValueChange={(enabled) => updateLearnSettings({ enabled })}
            />
          </ListItem>
          <ListItem
            title='Subtítulo en español debajo'
            disabled={!learn.enabled}
          >
            <SettingSwitch
              value={learn.showSecondary}
              disabled={!learn.enabled}
              onValueChange={(showSecondary) =>
                updateLearnSettings({ showSecondary })
              }
            />
          </ListItem>
          <ListItem
            title='Tamaño de letra'
            value={`${learn.fontSize}`}
            onPress={nextFont}
          />
        </ListGroup>

        <ListGroup title='Diccionario y palabras'>
          <ListItem
            title='Diccionario inglés → español'
            value={dictLabel}
            onPress={() => void ensureDictionary().catch(() => {})}
          />
          <ListItem
            title='Palabras guardadas'
            value={wordCount === null ? "—" : String(wordCount)}
          />
        </ListGroup>

        {!classic && (
          <ListGroup title='Reproductor'>
            <ListItem
              title='Usar el reproductor clásico'
              subtitle='Los subtítulos interactivos solo funcionan en él'
              textColor='blue'
              onPress={() => updateSettings({ videoPlayer: VideoPlayer.MPV })}
            />
          </ListGroup>
        )}

        <ListGroup title='Controles'>
          <ListItem
            title='Doble toque para avanzar/retroceder'
            subtitle={`${learn.doubleTapSeconds} s · quita los botones de salto`}
          >
            <SettingSwitch
              value={learn.doubleTapSeek}
              onValueChange={(doubleTapSeek) =>
                updateLearnSettings({ doubleTapSeek })
              }
            />
          </ListItem>
        </ListGroup>

        <ListGroup title='Acerca de'>
          <ListItem
            title='Versión del modo aprendizaje'
            value={LEARN_PHASE}
            onPress={onVersionTap}
          />
        </ListGroup>
        <Text className='text-xs text-neutral-500 px-4'>
          Toca una palabra para estudiarla. Mantén pulsada una palabra y toca
          otra para elegir la frase entre ambas.
        </Text>
      </View>
    </ScrollView>
  );
}
