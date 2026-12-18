// The TV's "add server" form looks for servers on the home network on its
// own, as the phone's login does, and lists them to pick with the remote.
// The first one found takes the focus, so OK connects to it straight away.
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Button } from "@/components/Button";
import { Text } from "@/components/common/Text";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { scaleSize } from "@/utils/scaleSize";
import { useLearnDiscovery } from "./useLearnDiscovery";

export const TVLocalServers = ({
  onSelect,
  disabled,
}: {
  onSelect: (url: string) => void;
  disabled?: boolean;
}) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const { servers, isSearching, startDiscovery } = useLearnDiscovery();

  useEffect(() => {
    startDiscovery();
  }, [startDiscovery]);

  if (servers.length === 0 && !isSearching) return null;

  return (
    <View
      style={{ marginBottom: scaleSize(24), paddingHorizontal: scaleSize(8) }}
    >
      <Text
        style={{
          color: "#a3a3a3",
          fontSize: typography.callout,
          marginBottom: scaleSize(12),
        }}
      >
        {servers.length > 0 ? t("server.servers") : t("server.searching")}
      </Text>
      {servers.map((server, i) => (
        <View key={server.address} style={{ marginBottom: scaleSize(12) }}>
          <Button
            onPress={() => onSelect(server.address)}
            disabled={disabled}
            hasTVPreferredFocus={i === 0}
            color='purple'
          >
            {server.serverName
              ? `${server.serverName} · ${server.address}`
              : server.address}
          </Button>
        </View>
      ))}
    </View>
  );
};
