import { useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { QRScanner } from '@/components/QRScanner';
import { Screen, Header, Card, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { duplicateQR } from '@/utils/qr';
export default function AddQR() {
  const { editor } = useLocalSearchParams<{ editor?: string }>();
  const app = useApp(),
    theme = useTheme();
  const [hash, setHash] = useState<string | null>(null),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false);
  const close = () => {
    if (editor === 'new') router.dismissTo('/alarm/new');
    else if (editor && app.alarms.some((alarm) => alarm.id === editor))
      router.dismissTo({ pathname: '/alarm/[id]', params: { id: editor } });
    else router.dismissTo('/qr');
  };
  if (!hash)
    return (
      <QRScanner
        description="Scan a QR code from somewhere away from your bed."
        onClose={close}
        onDetected={async (value) => {
          const duplicate = duplicateQR(value, app.qrs);
          if (duplicate) throw new Error(`This QR is already saved as “${duplicate.name}”.`);
          setHash(value);
        }}
      />
    );
  return (
    <Screen scroll>
      <Header title="Save QR code" back onBack={close} />
      <View style={{ alignItems: 'center', marginVertical: 36 }}>
        <IconButton icon="check-circle-outline" size={64} iconColor={theme.colors.primary} />
        <Text variant="headlineSmall">QR detected</Text>
        <Text style={{ marginTop: 8, color: theme.colors.onSurfaceVariant }}>
          Give this wake-up spot a name.
        </Text>
      </View>
      <Card>
        <TextInput
          mode="outlined"
          label="Name this QR"
          placeholder="Bathroom mirror"
          autoFocus
          value={name}
          onChangeText={setName}
          maxLength={60}
        />
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13 }}>
          Only a SHA-256 hash is saved. No photo or QR content is stored.
        </Text>
        <View style={styles.row}>
          <Button
            style={{ flex: 1 }}
            disabled={busy}
            onPress={() => {
              setHash(null);
              setName('');
            }}
          >
            Scan again
          </Button>
          <Button
            style={{ flex: 1 }}
            mode="contained"
            loading={busy}
            disabled={busy || !name.trim()}
            onPress={() => {
              setBusy(true);
              void app
                .addQR(name, hash)
                .then(close)
                .catch(reportError)
                .finally(() => setBusy(false));
            }}
          >
            Save
          </Button>
        </View>
      </Card>
    </Screen>
  );
}
