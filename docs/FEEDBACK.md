# Action feedback

Routine action results use the global Material Snackbar in `src/components/AppSnackbar.tsx`. The host sits inside the root Paper theme/Portal and survives route changes. It uses the app's current light/dark palette, rounded surfaces, leading status/action icons, a close button, accessible text and Paper's built-in entrance/exit animations. It stays above tabs and floating add buttons.

Use `showNotice({ message, icon?, kind?, action? })` from `src/services/notices.ts`. Successful alarm create/update/enable/disable, QR save/rename, alarm dismissal/snooze and detection-settings reset report concise results after their operation succeeds. `reportError()` keeps the full technical error in the console and displays the message with an error icon. Mandatory setup decisions remain dialogs.

Messages are queued in `notice-queue.ts`, so navigation and another action do not discard an available Undo. Duplicate non-action messages are suppressed. Ordinary feedback displays for four seconds, errors for seven, and messages with an action for eight. Android accessibility timeout preferences are honored. Backgrounding hides the snackbar and restarts its display interval on return. The outgoing notice remains mounted until the exit animation finishes. Stale callbacks cannot dismiss newer messages, and an action can be claimed only once.

## Deletion and Undo

Alarm and unused-QR deletions commit immediately. There is no delayed deletion timer: closing/expiring a snackbar cannot accidentally delete a subsequently restored item. Both offer **Undo** while their notification is visible; Undo is transient and is not a recycle bin surviving app termination.

The provider captures the original database record before deleting it. Alarm deletion cancels its schedule immediately. Undo restores its ID, label, options, QR relationships and enabled state, then restores the original future trigger (including a pending snooze target). If that target has passed, scheduling uses the next valid occurrence. An alarm that was disabled remains disabled. Existing rows are never overwritten by Undo. Original alarms retain their prior Face Wash configuration; normal exact-alarm/notification scheduling permissions are still enforced on restoration.

QR Undo restores the original ID, name, hash and creation timestamp through the normal uniqueness constraints. Used QR codes cannot be deleted and instead offer a Review action. If a dependent QR was removed or a conflicting QR was added, restoration fails visibly and offers Retry, rather than reporting a false success or overwriting new data.

Normal data mutations and restoration use the provider's serialized queue. Undo failure never reports success; scheduling failure rolls back the newly restored alarm row. A ringing alarm cannot be deleted from the editor. QR options use a Material menu and rename uses a Material dialog on all supported UI platforms.

## Verification

```powershell
npx expo lint
npx tsc --noEmit
npm test
python tests/database_test.py
npx expo export --platform web --output-dir dist/snackbar-web
node scripts/snackbar-qa.cjs
```

The browser test uses a mobile viewport and real app/database/actions. It checks creation, editing, toggles, auto-dismiss, deletion expiry/reload, restoration, a restored alarm actually firing after controlled clock advancement, QR save/rename/delete/Undo and light/dark styling. Camera hardware is represented by a stream of actual QR pixels; decoding and hashing are real. Native Android scheduling and screen-reader behavior still need phone verification.
