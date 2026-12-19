import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Camera } from 'expo-camera';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { Screen, Header, Card, styles } from '@/components/common';
import { FaceWashGuideIllustration } from '@/components/FaceWashGuideIllustration';
import { EXERCISES, exerciseReps, readExercise } from '@/features/face-wash/challenges';
import { isFaceWashValidated } from '@/features/face-wash/config';
import { requestFaceWashEnable } from '@/features/face-wash/editor';
import { nativeFaceWash } from '@/native/FaceWashModule';
import { useApp, reportError } from '@/store/AppProvider';

export default function FaceWashGuide() {
  const app = useApp(),
    theme = useTheme();
  const {
    editor,
    mode,
    exercise: choice,
    reps,
  } = useLocalSearchParams<{
    editor?: string;
    mode?: string;
    exercise?: string;
    reps?: string;
  }>();
  const exercise = readExercise(choice);
  const details = exercise ? EXERCISES[exercise] : undefined;
  const [canEnable, setCanEnable] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setCanEnable(false);
      if (nativeFaceWash && isFaceWashValidated(app.faceWashCapability)) {
        void Camera.getCameraPermissionsAsync()
          .then((permission) => {
            if (active) setCanEnable(permission.granted);
          })
          .catch(reportError);
      }
      return () => {
        active = false;
      };
    }, [app.faceWashCapability]),
  );

  const continueSetup = async () => {
    setBusy(true);
    try {
      if (
        !exercise &&
        mode === 'enable' &&
        editor &&
        canEnable &&
        nativeFaceWash &&
        isFaceWashValidated(app.faceWashCapability) &&
        (await Camera.getCameraPermissionsAsync()).granted
      ) {
        requestFaceWashEnable(editor);
        close();
      } else {
        // Replace the guide so finishing/cancelling the test returns to the original draft.
        router.replace({
          pathname: '/face-wash/test',
          params: { editor, prepared: '1', exercise, reps },
        });
      }
    } catch (error) {
      reportError(error);
    } finally {
      setBusy(false);
    }
  };

  const washSteps = [
    {
      icon: 'qrcode-scan',
      title: '1. Scan your assigned code first',
      body: 'Prepare a safe dry place for your phone before scanning. When the alarm rings, scan an assigned QR code or barcode. Sound and vibration then pause for 20 seconds, including camera startup. Finish the motions before time runs out, or the alarm rings normally and you must scan again.',
    },
    {
      icon: 'cellphone',
      title: '2. Place your phone securely',
      body: 'Keep the phone upright on a stable, dry surface, away from water and the edge of the sink. Do not hold it while washing.',
    },
    {
      icon: 'account-outline',
      title: '3. Face the front camera',
      body: 'Use good, even lighting. Stand back until your face, both shoulders, and hands fit in the preview. Keep the camera unobstructed.',
    },
    {
      icon: 'hand-wave-outline',
      title: '4. Move toward your face, then away',
      body: `Start with a hand away from your face. Bring it close, then move it away again. Repeat for ${app.faceWashConfig.requiredCycles} complete motion${app.faceWashConfig.requiredCycles === 1 ? '' : 's'}. Follow the on-screen progress.`,
    },
  ];
  const steps =
    details && exercise
      ? [
          {
            icon: 'qrcode-scan',
            title: 'Scan your assigned code',
            body: 'Sound and vibration pause for 45 seconds after the scan. Finish before time runs out. If the alarm resumes, scan again.',
          },
          {
            icon: 'cellphone',
            title: 'Set up your phone',
            body: 'Put the phone upright on a stable surface in a bright room with space to move.',
          },
          { icon: 'account-outline', title: 'Find your position', body: details.framing },
          {
            icon: 'human-handsup',
            title: `Complete ${exerciseReps(exercise, reps)} repetitions`,
            body: details.movement,
          },
        ]
      : washSteps;
  return (
    <Screen scroll>
      <Header title={details ? `${details.label} Guide` : 'Face Wash Guide'} back onBack={close} />
      <Text variant="headlineSmall">Set up a clear, safe view</Text>
      <FaceWashGuideIllustration exercise={exercise} />
      {steps.map((step) => (
        <Card key={step.title}>
          <View style={styles.row}>
            <Icon source={step.icon} size={26} color={theme.colors.primary} />
            <Text variant="titleMedium" style={{ flex: 1 }}>
              {step.title}
            </Text>
          </View>
          <Text style={{ lineHeight: 23, color: theme.colors.onSurfaceVariant }}>{step.body}</Text>
        </Card>
      ))}
      <Text style={{ lineHeight: 22, color: theme.colors.onSurfaceVariant }}>
        {!details && 'Detection checks motion, not water. '} Everything runs on your phone. No
        camera footage is saved or uploaded. If detection fails during an alarm, hold Emergency
        Dismiss continuously for ten seconds.
      </Text>
      {!nativeFaceWash && (
        <Text>Testing and enabling require the Android development or standalone app.</Text>
      )}
      <Button mode="contained" loading={busy} disabled={busy} onPress={() => void continueSetup()}>
        {!exercise && mode === 'enable' && editor && canEnable
          ? 'Enable Face Wash'
          : 'Test Detection'}
      </Button>
      <Button disabled={busy} onPress={close}>
        Cancel
      </Button>
    </Screen>
  );
}
