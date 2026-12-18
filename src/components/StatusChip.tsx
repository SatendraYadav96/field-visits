import { StyleSheet, Text, View } from 'react-native';
import { Visit } from '../types';
import { statusLabel, statusTone } from '../visits';
import { colors, radius, space } from '../theme';

const TONES = {
  ok: { bg: colors.okBg, fg: colors.ok },
  info: { bg: colors.infoBg, fg: colors.info },
  warn: { bg: colors.warnBg, fg: colors.warn },
  neutral: { bg: colors.neutralBg, fg: colors.muted },
};

export function StatusChip({ visit }: { visit: Visit }) {
  const tone = TONES[statusTone(visit)];
  return (
    <View style={[styles.chip, { backgroundColor: tone.bg }]}>
      <Text style={[styles.text, { color: tone.fg }]} accessibilityLabel={`Sync status: ${statusLabel(visit)}`}>
        {statusLabel(visit)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space(2.5),
    paddingVertical: space(1),
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 12, fontWeight: '600' },
});
