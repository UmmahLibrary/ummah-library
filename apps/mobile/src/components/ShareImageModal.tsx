import { useRef, useState } from "react";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "../Type";
import { useTheme } from "../theme";
import { FONT } from "../fonts";
import { useIntl } from "../i18n/I18nProvider";
import { LTR_TEXT, textDir } from "../text-direction";

// The card's palette is fixed, as on web (lib/share-image.ts), so the picture
// looks the same wherever it is shared, whatever the app theme.
const BG = "#0b1f17";
const FG = "#eef3ef";
const MUTED = "#8fb3a3";
const ACCENT = "#3fae7d";

interface Props {
  arabic: string;
  translations: { id: string; text: string; direction: "ltr" | "rtl" }[];
  /** "2:255" */
  reference: string;
  onClose: () => void;
}

/**
 * Preview of an āyah as a picture, and the button that shares it. The card is a
 * native view captured to PNG, so Arabic and Urdu are shaped by the platform.
 * Nothing leaves the device until the reader picks an app in the share sheet.
 */
export function ShareImageModal({ arabic, translations, reference, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useIntl();
  const card = useRef(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const share = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const uri = await captureRef(card, { format: "png", result: "tmpfile" });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: `Quran ${reference}` });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <ScrollView style={styles.scroll}>
          {/* collapsable={false}: Android would otherwise flatten the view away,
              leaving nothing to capture. */}
          <View ref={card} collapsable={false} style={styles.card}>
            <View style={styles.stripe} />
            <View style={styles.body}>
              <Text allowFontScaling={false} style={styles.arabic}>
                {arabic}
              </Text>
              {translations.map((tr) => (
                <Text
                  key={tr.id}
                  allowFontScaling={false}
                  style={[styles.translation, textDir(tr.direction)]}
                >
                  {tr.text}
                </Text>
              ))}
              <View style={styles.footer}>
                <Text allowFontScaling={false} style={styles.reference}>
                  {reference}
                </Text>
                <Text allowFontScaling={false} style={[styles.host, LTR_TEXT]}>
                  ummahlibrary.org
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
        {failed && (
          <Text style={[styles.failed, { color: FG }]} accessibilityRole="alert">
            {t("rd.imageFailed")}
          </Text>
        )}
        <View style={styles.buttons}>
          <Pressable style={[styles.button, { backgroundColor: colors.bgElev }]} onPress={onClose}>
            <Text style={[styles.buttonText, { color: colors.fg }]}>{t("rd.close")}</Text>
          </Pressable>
          <Pressable
            style={[styles.button, { backgroundColor: colors.accent }, busy && styles.busy]}
            onPress={() => void share()}
            disabled={busy}
          >
            <Text style={[styles.buttonText, { color: colors.bg }]}>{t("ayah.share")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    padding: 16,
    paddingVertical: 40,
    gap: 16,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  card: { backgroundColor: BG, direction: "ltr" },
  stripe: { height: 4, backgroundColor: ACCENT },
  body: { padding: 24, gap: 16 },
  arabic: {
    color: FG,
    fontFamily: FONT.arQuran,
    fontSize: 28,
    lineHeight: 58,
    textAlign: "right",
    writingDirection: "rtl",
  },
  translation: { color: MUTED, fontSize: 15, lineHeight: 24 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  reference: { color: ACCENT, fontSize: 14, fontWeight: "600" },
  host: { color: MUTED, fontSize: 12 },
  failed: { textAlign: "center", fontSize: 14 },
  buttons: { flexDirection: "row", gap: 12 },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 15, fontWeight: "600" },
  busy: { opacity: 0.6 },
});
