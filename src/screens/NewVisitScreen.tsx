import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewVisitInput, OUTCOMES, Outcome } from '../types';
import { MAX_NOTE, MAX_SHOP_NAME, hasProblems, validateDraft } from '../visits';
import { colors, radius, space } from '../theme';

export function NewVisitScreen({
  onCancel,
  onSave,
}: {
  onCancel: () => void;
  onSave: (input: NewVisitInput) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [shopName, setShopName] = useState('');
  const [outcome, setOutcome] = useState<Outcome>('sale');
  const [note, setNote] = useState('');
  const [problems, setProblems] = useState<ReturnType<typeof validateDraft>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save() {
    const found = validateDraft({ shopName, note });
    setProblems(found);
    if (hasProblems(found)) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({ shopName, outcome, note });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this visit on the phone.');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}
    >
      <View style={[styles.header, { paddingTop: insets.top + space(3) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} hitSlop={12}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
        <Text style={styles.title}>Log a visit</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Shop name</Text>
        <TextInput
          style={[styles.input, problems.shopName ? styles.inputError : null]}
          value={shopName}
          onChangeText={(text) => {
            setShopName(text);
            if (problems.shopName) {
              setProblems((current) => ({ ...current, shopName: undefined }));
            }
          }}
          placeholder="Sharma General Store"
          placeholderTextColor={colors.faint}
          maxLength={MAX_SHOP_NAME}
          autoCapitalize="words"
          returnKeyType="next"
          accessibilityLabel="Shop name"
        />
        {problems.shopName ? <Text style={styles.problem}>{problems.shopName}</Text> : null}

        <Text style={[styles.label, styles.labelSpaced]}>Outcome</Text>
        <View style={styles.outcomeRow}>
          {OUTCOMES.map((option) => {
            const selected = option.value === outcome;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                onPress={() => setOutcome(option.value)}
                style={({ pressed }) => [
                  styles.outcomeChip,
                  selected && styles.outcomeChipSelected,
                  pressed && !selected && styles.outcomeChipPressed,
                ]}
              >
                <Text style={[styles.outcomeText, selected && styles.outcomeTextSelected]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, styles.labelSpaced]}>Note (optional)</Text>
        <TextInput
          style={[styles.input, styles.noteInput, problems.note ? styles.inputError : null]}
          value={note}
          onChangeText={setNote}
          placeholder="What did they say? What should the next person know?"
          placeholderTextColor={colors.faint}
          multiline
          maxLength={MAX_NOTE}
          textAlignVertical="top"
          accessibilityLabel="Note"
        />
        <Text style={styles.counter}>
          {note.length}/{MAX_NOTE}
        </Text>
        {problems.note ? <Text style={styles.problem}>{problems.note}</Text> : null}

        {saveError ? <Text style={styles.problem}>{saveError}</Text> : null}

        <Text style={styles.hint}>
          Saving keeps the visit on this phone. It goes to the server when there is signal, and keeps retrying
          until it does.
        </Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space(4)) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save visit"
          onPress={save}
          disabled={saving}
          style={({ pressed }) => [styles.saveButton, pressed && styles.saveButtonPressed, saving && styles.saveDisabled]}
        >
          <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save visit'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space(5),
    paddingBottom: space(3),
    gap: space(3),
  },
  cancel: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  headerSpacer: { width: 52 },
  form: { paddingHorizontal: space(5), paddingBottom: space(6) },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  labelSpaced: { marginTop: space(5) },
  input: {
    marginTop: space(2),
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space(3.5),
    paddingVertical: space(3),
    fontSize: 16,
    color: colors.text,
  },
  inputError: { borderColor: colors.danger, borderWidth: 1 },
  noteInput: { minHeight: 110, paddingTop: space(3) },
  counter: { marginTop: space(1.5), fontSize: 12, color: colors.faint, textAlign: 'right' },
  problem: { marginTop: space(2), fontSize: 13, color: colors.danger },
  outcomeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) },
  outcomeChip: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  outcomeChipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  outcomeChipPressed: { backgroundColor: colors.neutralBg },
  outcomeText: { fontSize: 14, color: colors.text },
  outcomeTextSelected: { color: colors.onPrimary, fontWeight: '600' },
  hint: { marginTop: space(6), fontSize: 13, color: colors.muted, lineHeight: 19 },
  footer: {
    paddingHorizontal: space(5),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  saveButton: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: space(4), alignItems: 'center' },
  saveButtonPressed: { backgroundColor: colors.primaryPressed },
  saveDisabled: { opacity: 0.6 },
  saveText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
