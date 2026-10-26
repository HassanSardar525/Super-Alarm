import type { AlarmTestSession } from '../features/alarms/test-session';

/** Persist before scheduling; a failed submission must not leave a phantom test. */
export async function submitAlarmTest(
  session: AlarmTestSession,
  backend: {
    persist(session: AlarmTestSession | null): Promise<void>;
    schedule(session: AlarmTestSession): Promise<void>;
    cancel(id: string): Promise<void>;
  },
) {
  await backend.persist(session);
  try {
    await backend.schedule(session);
  } catch (error) {
    // Retain the snapshot if cancellation fails, so Stop Test can still recover it.
    await backend.cancel(session.id);
    await backend.persist(null);
    throw error;
  }
}
