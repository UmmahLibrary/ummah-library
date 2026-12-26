import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "../Type";
import type { NavigationProp } from "@react-navigation/native";
import { Icon } from "@ummahlibrary/ui";
import { useTheme, type Palette } from "../theme";
import { FONT } from "../fonts";
import { useIntl } from "../i18n/I18nProvider";
import { usePlayerActions, usePlayerState } from "../audio/PlayerProvider";
import type { RootTabParamList } from "../navigation/types";

/**
 * What is being recited, shown above the tab bar on every screen: pause, close,
 * or tap it to go to the verse. Hidden on that sūrah's own reader, whose dock
 * already has these controls.
 */
export function MiniPlayer({
  navigation,
  focused,
}: {
  navigation: NavigationProp<RootTabParamList>;
  /** The screen on show, to tell whether it is the reader being recited. */
  focused: { name: string; params?: object } | null;
}) {
  const { session, surahs } = usePlayerState();
  const { pause, resume, stop } = usePlayerActions();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, tf, locale } = useIntl();

  if (!session || session.word) return null;
  const { source, playingKey, paused, reciterName } = session;
  const params = focused?.params as { surah?: number | string } | undefined;
  if (
    source.kind === "surah" &&
    focused?.name === "SurahReader" &&
    Number(params?.surah) === source.id
  ) {
    return null;
  }

  const [sura, aya] = playingKey.split(":").map(Number) as [number, number];
  const meta = surahs.find((s) => s.number === sura);
  const name = locale === "ar" || locale === "ur" ? meta?.name : meta?.transliteration;
  const title = tf("pl.nowPlaying", { surah: name ?? sura, n: aya });

  const open = () => {
    if (source.kind === "juz") {
      navigation.navigate("Read", { screen: "JuzReader", params: { juz: source.id } });
    } else if (source.kind === "kids") {
      navigation.navigate("Learn", { screen: "KidsReader", params: { surah: source.id } });
    } else {
      navigation.navigate("Read", { screen: "SurahReader", params: { surah: source.id, aya } });
    }
  };

  return (
    <View style={styles.bar}>
      <Pressable
        style={styles.info}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${t("pl.open")}`}
      >
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {paused ? t("pl.paused") : reciterName}
        </Text>
      </Pressable>
      <Pressable
        style={styles.btn}
        onPress={paused ? resume : pause}
        accessibilityRole="button"
        accessibilityLabel={paused ? t("pl.play") : t("pl.pause")}
      >
        <Icon name={paused ? "play" : "pause"} size={20} color={colors.fg} />
      </Pressable>
      <Pressable
        style={styles.btn}
        onPress={stop}
        accessibilityRole="button"
        accessibilityLabel={t("pl.close")}
      >
        <Icon name="close" size={20} color={colors.fg} />
      </Pressable>
    </View>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: c.border,
      backgroundColor: c.bgElev,
    },
    info: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: "center" },
    title: { color: c.fg, fontSize: 15, fontFamily: FONT.bold },
    sub: { color: c.muted, fontSize: 13, fontFamily: FONT.medium },
    btn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  });
}
