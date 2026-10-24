import { createNoticeQueue } from './notice-queue';

export const notices = createNoticeQueue();
export const showNotice = notices.show;
export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';
export function reportError(error: unknown) {
  // This failure is handled below. Preserve diagnostics without replacing feedback
  // with Expo Go's development error overlay for ordinary validation failures.
  console.info('Action failed', error);
  showNotice({ kind: 'error', message: messageOf(error), duration: 7000 });
}
export function offerUndo(message: string, restore: () => Promise<void>, restoredMessage: string) {
  const attempt = async () => {
    try {
      await restore();
      showNotice({ message: restoredMessage, icon: 'backup-restore' });
    } catch (error) {
      console.info('Undo failed', error);
      showNotice({
        kind: 'error',
        message: messageOf(error),
        action: { label: 'Retry', onPress: attempt },
      });
    }
  };
  showNotice({ message, icon: 'trash-can-outline', action: { label: 'Undo', onPress: attempt } });
}
