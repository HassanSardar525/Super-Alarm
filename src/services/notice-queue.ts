export type Notice = {
  message: string;
  kind?: 'success' | 'error' | 'info';
  icon?: string;
  duration?: number;
  action?: { label: string; onPress(): void | Promise<void> };
};
export type ActiveNotice = Notice & { id: number; duration: number };
type Snapshot = { current: ActiveNotice | null; visible: boolean };

/** A route-independent queue. An Undo can be claimed only once, even on rapid taps. */
export function createNoticeQueue() {
  let snapshot: Snapshot = { current: null, visible: false };
  let sequence = 0;
  const pending: ActiveNotice[] = [];
  const listeners = new Set<() => void>();
  const update = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };
  const dismiss = (id: number) => {
    if (snapshot.current?.id === id && snapshot.visible) update({ ...snapshot, visible: false });
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show(notice: Notice) {
      // Background retries should not flood the UI with identical non-action messages.
      if (!notice.action) {
        const duplicate = [snapshot.visible ? snapshot.current : null, ...pending].find(
          (item) =>
            item && !item.action && item.message === notice.message && item.kind === notice.kind,
        );
        if (duplicate) return duplicate.id;
      }
      const next = {
        ...notice,
        id: ++sequence,
        duration: notice.duration ?? (notice.action ? 8000 : 4000),
      };
      if (snapshot.current) pending.push(next);
      else update({ current: next, visible: true });
      return next.id;
    },
    dismiss,
    finishExit(id: number) {
      if (snapshot.current?.id !== id || snapshot.visible) return;
      const next = pending.shift() ?? null;
      update({ current: next, visible: !!next });
    },
    takeAction(id: number) {
      if (snapshot.current?.id !== id || !snapshot.visible) return;
      const action = snapshot.current.action;
      dismiss(id);
      return action?.onPress;
    },
  };
}
