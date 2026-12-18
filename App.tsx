import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { TodayScreen } from './src/screens/TodayScreen';
import { NewVisitScreen } from './src/screens/NewVisitScreen';
import { useVisits } from './src/useVisits';
import { NewVisitInput } from './src/types';

export default function App() {
  const [screen, setScreen] = useState<'today' | 'new'>('today');
  const visits = useVisits();

  async function handleSave(input: NewVisitInput) {
    await visits.addVisit(input);
    setScreen('today');
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {screen === 'today' ? (
        <TodayScreen
          visits={visits.visits}
          loadState={visits.loadState}
          loadError={visits.loadError}
          syncing={visits.syncing}
          retryingId={visits.retryingId}
          lastSync={visits.lastSync}
          onReload={visits.reload}
          onSyncNow={() => void visits.syncNow({ force: true })}
          onRetry={(visit) => void visits.retry(visit)}
          onNewVisit={() => setScreen('new')}
        />
      ) : (
        <NewVisitScreen onCancel={() => setScreen('today')} onSave={handleSave} />
      )}
    </SafeAreaProvider>
  );
}
