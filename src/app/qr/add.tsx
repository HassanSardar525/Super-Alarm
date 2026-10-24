import { useState } from 'react';
import { View } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { QRScanner } from '@/components/QRScanner';
import { Screen, Header, Card, styles } from '@/components/common';
import { useApp, reportError } from '@/store/AppProvider';
import { duplicateQR, codeFormatLabel, type CodeFormat } from '@/utils/qr';
export default function AddQR() {
  const { editor } = useLocalSearchParams<{ editor?: string }>();
  const app = useApp(),
    theme = useTheme();
  const [hash, setHash] = useState<string | null>(null),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<CodeFormat>('qr');
  const close = () => {
    if (editor === 'new') router.dismissTo('/alarm/new');
    else if (editor && app.alarms.some((alarm) => alarm.id === editor))
      router.dismissTo({ pathname: '/alarm/[id]', params: { id: editor } });
    else router.dismissTo('/qr');
  };
  if (!hash)
    return (
      <QRScanner
        description="Scan a QR code or barcode tag somewhere away from your bed. Keep the entire code in view."
        onClose={close}
        onDetected={async (value, scannedFormat) => {
          const duplicate = duplicateQR(value, app.qrs);
          if (duplicate) throw new Error(`This code is already saved as “${duplicate.name}”.`);
          setFormat(scannedFormat);
          setHash(value);
        }}
      />
    );
  return (
    <Screen scroll>
      <Header title="Save code" back onBack={close} />
      <View style={{ alignItems: 'center', marginVertical: 36 }}>
        <IconButton icon="check-circle-outline" size={64} iconColor={theme.colors.primary} />
        <Text variant="headlineSmall">{format === 'qr' ? 'QR detected' : 'Barcode detected'}</Text>
        <Text>{codeFormatLabel(format)}</Text>
        <Text style={{ marginTop: 8, color: theme.colors.onSurfaceVariant }}>
          Give this wake-up spot a name.
        </Text>
      </View>
      <Card>
        <TextInput
          mode="outlined"
          label="Name this code"
          placeholder="Bathroom mirror"
          autoFocus
          value={name}
          onChangeText={setName}
          maxLength={60}
        />
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13 }}>
          Only a SHA-256 hash, name, and code format are saved. No photo or code content is stored.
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
                .addQR(name, hash, format)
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
