import { useLocalSearchParams } from 'expo-router';
import { AlarmEditor } from '@/components/AlarmEditor';
import { useApp } from '@/store/AppProvider';
import { EmptyState, Screen, Header } from '@/components/common';
export default function EditAlarm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const alarm = useApp().alarms.find((a) => a.id === id);
  return alarm ? (
    <AlarmEditor key={alarm.id} existing={alarm} />
  ) : (
    <Screen>
      <Header title="Alarm" back />
      <EmptyState icon="alarm-off" title="Alarm unavailable" body="This alarm has been removed." />
    </Screen>
  );
}
