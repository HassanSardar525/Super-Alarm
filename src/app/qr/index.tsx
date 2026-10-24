import { useState } from 'react';
import { FlatList, View } from 'react-native';
import {
  Button,
  Dialog,
  FAB,
  IconButton,
  Menu,
  Portal,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { router } from 'expo-router';
import { useApp, reportError } from '@/store/AppProvider';
import { Screen, Header, Card, EmptyState, styles } from '@/components/common';
import type { SavedQR } from '@/types';
import { showNotice } from '@/services/notices';
import { codeFormatLabel } from '@/utils/qr';
export default function QRLibrary() {
  const app = useApp(),
    theme = useTheme();
  const [editing, setEditing] = useState<SavedQR | null>(null),
    [name, setName] = useState(''),
    [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const deleteQR = (qr: SavedQR) => {
    setMenuId(null);
    const used = app.alarms.filter((a) => a.qrIds.includes(qr.id));
    if (used.length) {
      showNotice({
        kind: 'info',
        message: 'Code is in use. Remove its alarm assignments first.',
        action: {
          label: 'Review',
          onPress: () => router.push({ pathname: '/alarm/[id]', params: { id: used[0].id } }),
        },
      });
      return;
    }
    setBusy(true);
    void app
      .deleteQR(qr.id)
      .catch(reportError)
      .finally(() => setBusy(false));
  };
  return (
    <Screen>
      <Header title="QR & Barcodes" back>
        <IconButton
          icon="plus"
          accessibilityLabel="Add code"
          onPress={() => router.push('/qr/add')}
        />
      </Header>
      <FlatList
        data={app.qrs.filter((qr) => qr.name.toLowerCase().includes(search.toLowerCase()))}
        keyExtractor={(qr) => qr.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: 16 }}>
            <Card style={{ padding: 18, borderRadius: 18 }}>
              <View style={styles.row}>
                <IconButton icon="walk" iconColor={theme.colors.primary} style={{ margin: 0 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600' }}>A reason to get out of bed</Text>
                  <Text
                    style={{ color: theme.colors.onSurfaceVariant, lineHeight: 21, marginTop: 6 }}
                  >
                    Save codes in your bathroom, kitchen, or somewhere away from your bed.
                  </Text>
                </View>
              </View>
              <View style={styles.row}>
                <IconButton icon="shield-lock-outline" size={16} style={{ margin: 0 }} />
                <Text style={{ fontSize: 12, color: theme.colors.primary }}>
                  Stored locally · No photos or code contents saved
                </Text>
              </View>
            </Card>
            {!!app.qrs.length && (
              <TextInput
                mode="outlined"
                label="Search codes"
                value={search}
                onChangeText={setSearch}
                left={<TextInput.Icon icon="magnify" />}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="qrcode"
            title={search ? 'No matching codes' : 'No saved codes'}
            body="Scan a QR code or barcode tag you can reach when your alarm rings."
            action={search ? undefined : 'Add code'}
            onPress={() => router.push('/qr/add')}
          />
        }
        renderItem={({ item }) => {
          const count = app.alarms.filter((a) => a.qrIds.includes(item.id)).length;
          return (
            <Card style={{ borderRadius: 18, padding: 16 }}>
              <View style={styles.row}>
                <IconButton
                  icon={item.format === 'qr' ? 'qrcode' : 'barcode'}
                  size={27}
                  iconColor={theme.colors.primary}
                  style={{
                    backgroundColor: theme.colors.secondaryContainer,
                    margin: 0,
                    borderRadius: 14,
                    width: 48,
                    height: 48,
                  }}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="titleMedium">{item.name}</Text>
                  <Text style={{ fontSize: 12, color: theme.colors.primary }}>
                    {codeFormatLabel(item.format)}
                  </Text>
                  <Text
                    style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 6 }}
                  >
                    Added{' '}
                    {new Date(item.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                    {count ? ` · ${count} alarm${count === 1 ? '' : 's'}` : ' · Ready to use'}
                  </Text>
                </View>
                <Menu
                  visible={menuId === item.id}
                  onDismiss={() => setMenuId(null)}
                  anchor={
                    <IconButton
                      icon="dots-vertical"
                      accessibilityLabel={`Options for ${item.name}`}
                      disabled={busy}
                      onPress={() => setMenuId(item.id)}
                    />
                  }
                >
                  <Menu.Item
                    title="Rename"
                    leadingIcon="pencil-outline"
                    onPress={() => {
                      setMenuId(null);
                      setEditing(item);
                      setName(item.name);
                    }}
                  />
                  <Menu.Item
                    title="Delete"
                    leadingIcon="trash-can-outline"
                    onPress={() => deleteQR(item)}
                  />
                </Menu>
              </View>
            </Card>
          );
        }}
      />
      <FAB
        icon="plus"
        label="Add code"
        color={theme.colors.onPrimary}
        style={{
          position: 'absolute',
          bottom: 24,
          right: 20,
          backgroundColor: theme.colors.primary,
        }}
        onPress={() => router.push('/qr/add')}
      />
      <Portal>
        <Dialog
          visible={!!editing}
          onDismiss={() => {
            if (!busy) setEditing(null);
          }}
        >
          <Dialog.Title>Rename code</Dialog.Title>
          <Dialog.Content>
            <TextInput autoFocus label="Name" value={name} onChangeText={setName} maxLength={60} />
          </Dialog.Content>
          <Dialog.Actions>
            <Button disabled={busy} onPress={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={busy || !name.trim()}
              onPress={() => {
                if (!editing) return;
                setBusy(true);
                void app
                  .renameQR(editing.id, name)
                  .then(() => setEditing(null))
                  .catch(reportError)
                  .finally(() => setBusy(false));
              }}
            >
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}
