import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TodayScreen } from '../../src/screens/TodayScreen';
import { NewVisitScreen } from '../../src/screens/NewVisitScreen';
import { createVisit } from '../../src/visits';
import { Visit } from '../../src/types';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
}

function visit(shop: string, overrides: Partial<Visit> = {}): Visit {
  const base = createVisit({ shopName: shop, outcome: 'sale', note: 'Two boxes taken' }, `visit-${shop}`, new Date());
  return { ...base, ...overrides };
}

const baseProps = {
  visits: [] as Visit[],
  loadState: 'ready' as const,
  loadError: null,
  syncing: false,
  retryingId: null,
  lastSync: null,
  onReload: jest.fn(),
  onSyncNow: jest.fn(),
  onRetry: jest.fn(),
  onNewVisit: jest.fn(),
};

describe('Today', () => {
  it('shows a loading state while storage opens', async () => {
    const view = await wrap(<TodayScreen {...baseProps} loadState="loading" />);
    expect(view.getByText("Opening today's visits…")).toBeTruthy();
  });

  it('shows an error state with a way out', async () => {
    const onReload = jest.fn();
    const view = await wrap(
      <TodayScreen {...baseProps} loadState="error" loadError="Storage would not open." onReload={onReload} />
    );
    expect(view.getByText("Couldn't open your saved visits")).toBeTruthy();
    await fireEvent.press(view.getByText('Try again'));
    expect(onReload).toHaveBeenCalled();
  });

  it('shows an empty state that says what to do next', async () => {
    const view = await wrap(<TodayScreen {...baseProps} />);
    expect(view.getByText('No visits yet today')).toBeTruthy();
    expect(view.getByText('Log a visit')).toBeTruthy();
  });

  it('lists today visits with their sync status and a retry for a failure', async () => {
    const onRetry = jest.fn();
    const failed = visit('Corner Shop', { status: 'failed', attempts: 2, lastError: 'No signal.' });
    const synced = visit('Sharma Store', { status: 'synced', syncedAt: new Date().toISOString() });
    const view = await wrap(<TodayScreen {...baseProps} visits={[failed, synced]} onRetry={onRetry} />);

    expect(view.getByText('Corner Shop')).toBeTruthy();
    expect(view.getByText('Sharma Store')).toBeTruthy();
    expect(view.getByText('1 of 2 synced · 1 waiting')).toBeTruthy();
    expect(view.getByText('Synced')).toBeTruthy();
    expect(view.getByText(/No signal\./)).toBeTruthy();

    await fireEvent.press(view.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ shopName: 'Corner Shop' }));
  });
});

describe('Log a visit', () => {
  it('saves the shop name, outcome and note', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const view = await wrap(<NewVisitScreen onCancel={jest.fn()} onSave={onSave} />);

    await fireEvent.changeText(view.getByLabelText('Shop name'), 'Sharma Store');
    await fireEvent.press(view.getByLabelText('No sale'));
    await fireEvent.changeText(view.getByLabelText('Note'), 'Owner wants a callback Friday');
    await fireEvent.press(view.getByLabelText('Save visit'));

    expect(onSave).toHaveBeenCalledWith({
      shopName: 'Sharma Store',
      outcome: 'no_sale',
      note: 'Owner wants a callback Friday',
    });
  });

  it('refuses to save without a shop name and says why', async () => {
    const onSave = jest.fn();
    const view = await wrap(<NewVisitScreen onCancel={jest.fn()} onSave={onSave} />);

    await fireEvent.press(view.getByLabelText('Save visit'));

    expect(onSave).not.toHaveBeenCalled();
    expect(view.getByText('Add the shop name so you can tell the visits apart.')).toBeTruthy();
  });

  it('keeps the form open and explains when the phone cannot save', async () => {
    const onSave = jest.fn().mockRejectedValue(new Error('Storage is full.'));
    const view = await wrap(<NewVisitScreen onCancel={jest.fn()} onSave={onSave} />);

    await fireEvent.changeText(view.getByLabelText('Shop name'), 'Sharma Store');
    await fireEvent.press(view.getByLabelText('Save visit'));

    expect(await view.findByText('Storage is full.')).toBeTruthy();
  });
});
