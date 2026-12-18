import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Visit } from '../types';
import { formatTime, outcomeLabel } from '../visits';
import { colors, radius, space } from '../theme';
import { StatusChip } from './StatusChip';

export function VisitRow({
  visit,
  onRetry,
  retrying,
}: {
  visit: Visit;
  onRetry: (visit: Visit) => void;
  retrying: boolean;
}) {
  const canRetry = visit.status === 'failed' || visit.status === 'pending';
  return (
    <View style={styles.card} accessible accessibilityLabel={`${visit.shopName}, ${outcomeLabel(visit.outcome)}`}>
      <View style={styles.header}>
        <Text style={styles.shop} numberOfLines={2}>
          {visit.shopName}
        </Text>
        <Text style={styles.time}>{formatTime(visit.createdAt)}</Text>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.outcome}>{outcomeLabel(visit.outcome)}</Text>
        <StatusChip visit={visit} />
      </View>

      {visit.note.length > 0 ? (
        <Text style={styles.note} numberOfLines={3}>
          {visit.note}
        </Text>
      ) : null}

      {visit.status === 'failed' ? (
        <View style={styles.errorRow}>
          <Text style={styles.error} numberOfLines={2}>
            {visit.lastError ?? 'Not sent yet.'}
            {visit.attempts > 1 ? ` (${visit.attempts} tries)` : ''}
          </Text>
          {canRetry ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Retry sending the visit to ${visit.shopName}`}
              onPress={() => onRetry(visit)}
              disabled={retrying}
              hitSlop={8}
              style={({ pressed }) => [styles.retry, pressed && styles.retryPressed, retrying && styles.retryDisabled]}
            >
              <Text style={styles.retryText}>{retrying ? 'Retrying…' : 'Retry'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space(4),
    marginBottom: space(3),
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  shop: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  time: { fontSize: 13, color: colors.faint, fontVariant: ['tabular-nums'] },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space(2),
    gap: space(2),
  },
  outcome: { fontSize: 14, color: colors.muted },
  note: { marginTop: space(2), fontSize: 14, lineHeight: 20, color: colors.text },
  errorRow: {
    marginTop: space(3),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  error: { flex: 1, fontSize: 13, color: colors.warn },
  retry: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  retryPressed: { backgroundColor: colors.primaryPressed },
  retryDisabled: { opacity: 0.6 },
  retryText: { color: colors.onPrimary, fontSize: 13, fontWeight: '600' },
});
