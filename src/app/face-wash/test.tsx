import { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Text } from 'react-native-paper';
import { FaceWashSession } from '@/components/FaceWashSession';
import { Card, Header, Screen } from '@/components/common';
import { useApp } from '@/store/AppProvider';
import { requestFaceWashEnable } from '@/features/face-wash/editor';

export default function FaceWashTest() {
  const app = useApp();
  const { editor, prepared } = useLocalSearchParams<{ editor?: string; prepared?: string }>();
  const [successful, setSuccessful] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  if (prepared !== '1')
    return <Redirect href={{ pathname: '/face-wash/guide', params: { editor, mode: 'test' } }} />;
  if (successful)
    return (
      <Screen scroll>
        <Header title="Face Wash Test" />
        <Card>
          <Text variant="headlineSmall">Face Wash Detection Works ✓</Text>
          <Text>
            Your device successfully detected {app.faceWashConfig.requiredCycles} face-washing
            motions. You can now use this challenge for alarms.
          </Text>
          <Button
            mode="contained"
            onPress={() => {
              if (editor) requestFaceWashEnable(editor);
              close();
            }}
          >
            {editor ? 'Enable Feature' : 'Done'}
          </Button>
        </Card>
      </Screen>
    );
  return (
    <FaceWashSession
      onCancel={close}
      onSuccess={async () => {
        await app.recordFaceWashTest();
        setSuccessful(true);
      }}
    />
  );
}
