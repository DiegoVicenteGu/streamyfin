import type React from "react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Text, View } from "react-native";
// learn: UDP broadcast plus an HTTP scan of the local network (learn/discovery).
import { useLearnDiscovery } from "@/learn/discovery/useLearnDiscovery";
import { Button } from "./Button";
import { ListGroup } from "./list/ListGroup";
import { ListItem } from "./list/ListItem";

interface Props {
  onServerSelect?: (server: { address: string; serverName?: string }) => void;
}

const JellyfinServerDiscovery: React.FC<Props> = ({ onServerSelect }) => {
  const { servers, isSearching, startDiscovery } = useLearnDiscovery();
  const { t } = useTranslation();

  // learn: look once on its own when the login screen opens.
  useEffect(() => {
    if (!Platform.isTV) startDiscovery();
  }, []);

  return (
    <View className='mt-2'>
      <Button onPress={startDiscovery} color='black'>
        <Text className='text-white text-center'>
          {isSearching
            ? t("server.searching")
            : t("server.search_for_local_servers")}
        </Text>
      </Button>

      {servers.length ? (
        <ListGroup title={t("server.servers")} className='mt-4'>
          {servers.map((server) => (
            <ListItem
              key={server.address}
              onPress={() =>
                onServerSelect?.({
                  address: server.address,
                  serverName: server.serverName,
                })
              }
              title={server.serverName ?? server.address}
              subtitle={server.serverName ? server.address : undefined}
              showArrow
            />
          ))}
        </ListGroup>
      ) : null}
    </View>
  );
};

export default JellyfinServerDiscovery;
