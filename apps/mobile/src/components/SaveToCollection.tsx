import { useMemo, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "../Type";
import {
  isInCollection,
  saveToNamedCollection,
  toggleAyah,
  type VerseKey,
} from "@ummahlibrary/core";
import { Icon } from "@ummahlibrary/ui";
import { useTheme, type Palette } from "../theme";
import { useLibrary, newCollectionId } from "../state/LibraryContext";
import { useIntl } from "../i18n/I18nProvider";

/**
 * Per-ayah "Save" affordance: toggles the ayah into one or more bookmark
 * collections (ayah-level, separate from surah bookmarks). Mirrors the web
 * reader's ☆ Save flow. `asIcon` renders just the bookmark glyph (reader row).
 */
export function SaveToCollection({
  sura,
  aya,
  asIcon = false,
  trigger,
  open: openProp,
  onOpenChange,
}: {
  sura: number;
  aya: number;
  asIcon?: boolean;
  /** Custom trigger (e.g. the reader's labelled per-āyah action button). */
  trigger?: (open: () => void, saved: boolean) => ReactNode;
  /** Optional control of the sheet, so "Add a reflection" can open it too. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { collections, updateCollections, notes, setNote } = useLibrary();
  const { t, tf, num } = useIntl();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = onOpenChange ?? setOpenState;
  const [newName, setNewName] = useState("");

  const ref: VerseKey = { sura, aya };
  const saved = collections.some((c) => isInCollection(c, ref));

  function toggle(id: string) {
    updateCollections(toggleAyah(collections, id, ref));
  }

  function addCollection() {
    const name = newName.trim();
    if (!name) return;
    const id = newCollectionId();
    // Create and add — or, if that name already exists, save into it.
    updateCollections(saveToNamedCollection(collections, id, name, ref));
    setNewName("");
  }

  return (
    <>
      {trigger ? (
        trigger(() => setOpen(true), saved)
      ) : asIcon ? (
        <Pressable
          onPress={() => setOpen(true)}
          // 18px icon + 8px hitSlop was a 34×34 tap target, short of the
          // 44×44dp minimum — for a button rendered once per āyah across
          // the whole reader, worth getting right. 13 on each side reaches
          // 44×44 exactly.
          hitSlop={13}
          accessibilityLabel={t("rd.save.ayahA11y")}
        >
          <Icon name="bookmark" size={18} color={saved ? colors.accent : colors.faint} sw={1.8} />
        </Pressable>
      ) : (
        <Pressable style={[styles.btn, saved && styles.btnOn]} onPress={() => setOpen(true)}>
          <Text style={[styles.btnText, saved && styles.btnTextOn]}>
            {saved ? `★ ${t("ayah.saved")}` : `☆ ${t("ayah.save")}`}
          </Text>
        </Pressable>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
          // Tap-outside wrappers aren't a11y elements: accessible, they folded
          // the whole sheet into one node VoiceOver couldn't look inside.
          accessible={false}
        >
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Pressable
              style={styles.sheet}
              onPress={(e) => e.stopPropagation()}
              accessible={false}
              accessibilityViewIsModal
              onAccessibilityEscape={() => setOpen(false)}
            >
              <Text style={styles.title}>
                {tf("rd.save.title", { ref: `${num(sura)}:${num(aya)}` })}
              </Text>

              <ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
                {collections.length === 0 ? (
                  <Text style={styles.muted}>{t("rd.save.empty")}</Text>
                ) : (
                  collections.map((c) => {
                    const on = isInCollection(c, ref);
                    return (
                      <Pressable
                        key={c.id}
                        style={styles.row}
                        onPress={() => toggle(c.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={tf("rd.save.rowA11y", {
                          name: c.name,
                          n: c.ayahs.length,
                        })}
                      >
                        <Text style={[styles.check, on && styles.checkOn]}>{on ? "☑" : "☐"}</Text>
                        <Text style={styles.rowName}>{c.name}</Text>
                        <Text style={styles.rowCount}>{num(c.ayahs.length)}</Text>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>

              <View style={styles.newRow}>
                <TextInput
                  style={styles.input}
                  placeholder={t("rd.save.newPh")}
                  placeholderTextColor={colors.muted}
                  value={newName}
                  onChangeText={setNewName}
                  onSubmitEditing={addCollection}
                  returnKeyType="done"
                />
                <Pressable style={styles.addBtn} onPress={addCollection}>
                  <Text style={styles.addText}>{t("rd.add")}</Text>
                </Pressable>
              </View>

              <TextInput
                style={[styles.input, styles.note]}
                placeholder={t("ayah.notePlaceholder")}
                placeholderTextColor={colors.muted}
                accessibilityLabel={t("ayah.reflection")}
                value={notes[`${sura}:${aya}`] ?? ""}
                onChangeText={(text) => setNote(ref, text)}
                multiline
              />

              <Pressable style={styles.done} onPress={() => setOpen(false)}>
                <Text style={styles.doneText}>{t("rd.done")}</Text>
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    btn: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.bgElev,
    },
    btnOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
    btnText: { color: c.muted, fontSize: 13 },
    btnTextOn: { color: c.accent, fontWeight: "600" },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: c.bgElev,
      borderTopStartRadius: 20,
      borderTopEndRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
      padding: 20,
      gap: 12,
    },
    title: { color: c.fg, fontSize: 17, fontWeight: "700" },
    muted: { color: c.muted, fontSize: 14, paddingVertical: 10 },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
    check: { color: c.muted, fontSize: 20 },
    checkOn: { color: c.accent },
    rowName: { color: c.fg, fontSize: 15, flex: 1 },
    rowCount: { color: c.faint, fontSize: 13 },
    newRow: { flexDirection: "row", gap: 8, alignItems: "center" },
    input: {
      flex: 1,
      backgroundColor: c.bg,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 10,
      color: c.fg,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
    },
    note: { flex: 0, minHeight: 72, textAlignVertical: "top" },
    addBtn: {
      paddingVertical: 9,
      paddingHorizontal: 16,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.accent,
      backgroundColor: c.accentSoft,
    },
    addText: { color: c.accent, fontSize: 14, fontWeight: "700" },
    done: {
      marginTop: 4,
      paddingVertical: 12,
      borderRadius: 11,
      backgroundColor: c.accent,
      alignItems: "center",
    },
    doneText: { color: c.ink, fontSize: 15, fontWeight: "700" },
  });
}
