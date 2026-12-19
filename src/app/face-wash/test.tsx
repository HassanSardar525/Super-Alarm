import { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Text } from 'react-native-paper';
import { FaceWashSession } from '@/components/FaceWashSession';
import { Card, Header, Screen } from '@/components/common';
import { useApp } from '@/store/AppProvider';
import { setState } from '@/database';
import {
  EXERCISES,
  exerciseReps,
  exerciseValidationKey,
  readExercise,
} from '@/features/face-wash/challenges';
import { requestFaceWashEnable } from '@/features/face-wash/editor';

export default function FaceWashTest() {
  const app = useApp();
  const {
    editor,
    prepared,
    exercise: choice,
    reps,
  } = useLocalSearchParams<{
    editor?: string;
    prepared?: string;
    exercise?: string;
    reps?: string;
  }>();
  const exercise = readExercise(choice);
  const label = exercise ? EXERCISES[exercise].label : 'Face Wash';
  const required = exercise ? exerciseReps(exercise, reps) : app.faceWashConfig.requiredCycles;
  const [successful, setSuccessful] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  if (prepared !== '1')
    return (
      <Redirect
        href={{ pathname: '/face-wash/guide', params: { editor, mode: 'test', exercise, reps } }}
      />
    );
  if (successful)
    return (
      <Screen scroll>
        <Header title={`${label} Test`} />
        <Card>
          <Text variant="headlineSmall">{label} Detection Works ✓</Text>
          <Text>
            Your device successfully detected {required} movements. You can now use this challenge
            for alarms.
          </Text>
          <Button
            mode="contained"
            onPress={() => {
              if (editor) requestFaceWashEnable(editor, exercise);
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
      exercise={exercise}
      savedConfig={exercise ? { ...app.faceWashConfig, requiredCycles: required } : undefined}
      onSuccess={async () => {
        if (exercise) await setState(exerciseValidationKey(exercise), true);
        else await app.recordFaceWashTest();
        setSuccessful(true);
      }}
    />
  );
}
