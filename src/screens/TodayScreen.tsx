import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Visit } from '../types';
import { formatDay, formatTime, isToday, newestFirst } from '../visits';
import { LoadState, LastSync } from '../useVisits';
import { VisitRow } from '../components/VisitRow';
import { colors, radius, space } from '../theme';

interface Props {
  visits: Visit[];
  loadState: LoadState;
  loadError: string | null;
  syncing: boolean;
  retryingId: string | null;
  lastSync: LastSync | null;
  onReload: () => void;
  onSyncNow: () => void;
  onRetry: (visit: Visit) => void;
  onNewVisit: () => void;
}

export function TodayScreen({
  visits,
  loadState,
  loadError,
  syncing,
  retryingId,
  lastSync,
  onReload,
  onSyncNow,
  onRetry,
  onNewVisit,
}: Props) {
  const insets = useSafeAreaInsets();
  const now = new Date();
  const ordered = newestFirst(visits);
  const todays = ordered.filter((visit) => isToday(visit.createdAt, now));
  const older = ordered.length - todays.length;
  const synced = todays.filter((visit) => visit.status === 'synced').length;
  const waiting = todays.length - synced;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Field visits</Text>
        <Text style={styles.title}>Today</Text>
        <Text style={styles.subtitle}>{formatDay(now)}</Text>
      </View>

      {loadState === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.centerText}>Opening today's visits…</Text>
        </View>
      ) : loadState === 'error' ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>Couldn't open your saved visits</Text>
          <Text style={styles.centerText}>{loadError ?? 'Something on this phone went wrong.'}</Text>
          <Pressable accessibilityRole="button" onPress={onReload} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {todays.length > 0 ? (
          <View style={styles.syncCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.syncTitle}>
                {waiting === 0
                  ? `All ${synced} of today's visits are synced`
                  : `${synced} of ${todays.length} synced · ${waiting} waiting`}
              </Text>
              <Text style={styles.syncMeta}>
                {lastSync
                  ? `Last attempt ${formatTime(lastSync.at)} · ${lastSync.synced} sent, ${lastSync.failed} failed`
                  : 'Visits save on the phone first, then send when there is signal.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sync now"
              onPress={onSyncNow}
              disabled={syncing}
              style={({ pressed }) => [
                styles.syncButton,
                pressed && styles.syncButtonPressed,
                syncing && styles.syncButtonDisabled,
              ]}
            >
              <Text style={styles.syncButtonText}>{syncing ? 'Sending…' : 'Sync now'}</Text>
            </Pressable>
          </View>
          ) : null}

          {todays.length === 0 ? (
            <View style={styles.center}>
              <Text style={styles.centerTitle}>No visits yet today</Text>
              <Text style={styles.centerText}>
                Log the first shop you walk into. It saves on the phone, with or without signal.
              </Text>
              <Pressable accessibilityRole="button" onPress={onNewVisit} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Log a visit</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={todays}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <VisitRow visit={item} onRetry={onRetry} retrying={retryingId === item.id} />
              )}
              contentContainerStyle={styles.listContent}
              ListFooterComponent={
                older > 0 ? (
                  <Text style={styles.footer}>
                    {older} older {older === 1 ? 'visit is' : 'visits are'} saved on this phone too. Only today is
                    shown here.
                  </Text>
                ) : undefined
              }
            />
          )}

          {todays.length > 0 ? (
            <View style={[styles.footerBar, { paddingBottom: Math.max(insets.bottom, space(4)) }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Log a visit"
                onPress={onNewVisit}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
              >
                <Text style={styles.primaryButtonText}>Log a visit</Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space(5), paddingTop: space(3), paddingBottom: space(4) },
  eyebrow: { fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.faint, fontWeight: '600' },
  title: { fontSize: 32, fontWeight: '700', color: colors.text, marginTop: space(1) },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: space(1) },
  syncCard: {
    marginHorizontal: space(5),
    padding: space(4),
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
  },
  syncTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  syncMeta: { fontSize: 12, color: colors.muted, marginTop: space(1.5), lineHeight: 16 },
  syncButton: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2.5),
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  syncButtonPressed: { backgroundColor: colors.primaryPressed },
  syncButtonDisabled: { opacity: 0.5 },
  syncButtonText: { color: colors.onPrimary, fontWeight: '600', fontSize: 13 },
  listContent: { paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(6) },
  footer: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: space(2) },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(8), gap: space(2) },
  centerTitle: { fontSize: 17, fontWeight: '600', color: colors.text, textAlign: 'center' },
  centerText: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  secondaryButton: {
    marginTop: space(2),
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  secondaryButtonText: { color: colors.primary, fontWeight: '600' },
  footerBar: {
    paddingHorizontal: space(5),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: space(4),
    alignItems: 'center',
  },
  primaryButtonPressed: { backgroundColor: colors.primaryPressed },
  primaryButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
