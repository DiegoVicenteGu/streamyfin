// The "Subtítulos de estudio" switch in the Classic player's menu. Our lines
// are drawn over the video, apart from mpv's tracks, so the player's own
// subtitle list cannot turn them off; this switch can. Turned off, the track
// picked in that list is shown again by mpv.
import type { OptionGroup } from "@/components/PlatformDropdown";
import { getLearnSettings, updateLearnSettings } from "../store/settings";

export const STUDY_MENU_TITLE = "Subtítulos de estudio";

export const studySubtitlesGroup = (
  enabled: boolean,
  restorePlayerTrack: () => void,
): OptionGroup => ({
  title: STUDY_MENU_TITLE,
  options: [
    {
      type: "toggle",
      label: "Subtítulos en inglés para tocar",
      value: enabled,
      onToggle: () => {
        const next = !getLearnSettings().enabled;
        updateLearnSettings({ enabled: next });
        if (!next) restorePlayerTrack();
      },
    },
  ],
});
