export type AlarmReadiness = {
  exactAllowed: boolean | null;
  notificationsAllowed: boolean | null;
  channelAllowed: boolean | null;
  fullScreenAllowed: boolean | null;
  alarmVolume: { current: number; max: number; muted: boolean } | null;
  backgroundRestricted: boolean | null;
  batteryOptimized: boolean | null;
  powerSaveMode: boolean | null;
};
export type ReadinessStatus =
  'Needs attention' | 'Review recommended' | 'Checks passed' | 'Unavailable';
export type ReadinessRow = {
  key: string;
  title: string;
  detail: string;
  status: ReadinessStatus;
  action:
    | 'exact'
    | 'notifications'
    | 'channel'
    | 'full'
    | 'sound'
    | 'background'
    | 'battery'
    | 'power'
    | 'camera';
  actionLabel: string;
};
export function readinessRows(
  data: AlarmReadiness | null,
  camera: boolean | null | 'unused',
): ReadinessRow[] {
  const status = (value: boolean | null | undefined, advisory = false): ReadinessStatus =>
    value == null
      ? 'Unavailable'
      : value
        ? 'Checks passed'
        : advisory
          ? 'Review recommended'
          : 'Needs attention';
  const volume = data?.alarmVolume;
  const validVolume =
    volume &&
    Number.isFinite(volume.current) &&
    Number.isFinite(volume.max) &&
    volume.max > 0 &&
    volume.current >= 0 &&
    volume.current <= volume.max;
  const rows: ReadinessRow[] = [
    {
      key: 'exact',
      title: 'Precise alarms',
      detail: 'Triggers alarms at the exact time you choose.',
      status: status(data?.exactAllowed),
      action: 'exact',
      actionLabel: 'Allow precise alarms',
    },
    {
      key: 'notifications',
      title: 'Notifications',
      detail: 'Needed to display ringing alarms and timer controls.',
      status: status(data?.notificationsAllowed),
      action: 'notifications',
      actionLabel: 'Allow notifications',
    },
    {
      key: 'channel',
      title: 'Alarm notification channel',
      detail: 'The ringing-alarm channel and its group must be enabled.',
      status: status(data?.channelAllowed),
      action: 'channel',
      actionLabel: 'Open alarm notifications',
    },
    {
      key: 'full',
      title: 'Full-screen alarms',
      detail: 'Shows the alarm over the lock screen. Without this, open the alarm notification.',
      status: status(data?.fullScreenAllowed, true),
      action: 'full',
      actionLabel: 'Allow full-screen alarms',
    },
    {
      key: 'volume',
      title: 'Alarm volume',
      detail: validVolume
        ? `${Math.round((volume.current / volume.max) * 100)}%${volume.muted ? ' · Muted' : ''}. Uses alarm volume, not media volume.`
        : 'The phone could not report its alarm volume.',
      status: validVolume ? status(volume.current > 0 && !volume.muted) : 'Unavailable',
      action: 'sound',
      actionLabel: 'Open sound settings',
    },
    {
      key: 'background',
      title: 'Background activity',
      detail: 'Android can restrict background work for this app.',
      status: status(data?.backgroundRestricted == null ? null : !data.backgroundRestricted, true),
      action: 'background',
      actionLabel: 'Review app battery settings',
    },
    {
      key: 'battery',
      title: 'Battery optimization',
      detail: 'Optimization is enabled on many phones. Review it if alarms are delayed.',
      status: status(data?.batteryOptimized == null ? null : !data.batteryOptimized, true),
      action: 'battery',
      actionLabel: 'Review battery optimization',
    },
    {
      key: 'power',
      title: 'Battery Saver',
      detail: 'Power-saving modes can add restrictions. Manufacturer behavior varies.',
      status: status(data?.powerSaveMode == null ? null : !data.powerSaveMode, true),
      action: 'power',
      actionLabel: 'Open Battery Saver',
    },
  ];
  if (camera !== 'unused')
    rows.push({
      key: 'camera',
      title: 'Camera for scan challenges',
      detail: 'Used by enabled QR/barcode and Face Wash alarms. Camera footage is never saved.',
      status: status(camera),
      action: 'camera',
      actionLabel: 'Allow camera',
    });
  return rows;
}
export function readinessSummary(rows: ReadinessRow[]): ReadinessStatus {
  if (rows.some((row) => row.status === 'Needs attention')) return 'Needs attention';
  if (rows.some((row) => row.status === 'Unavailable')) return 'Unavailable';
  if (rows.some((row) => row.status === 'Review recommended')) return 'Review recommended';
  return rows.length ? 'Checks passed' : 'Unavailable';
}
