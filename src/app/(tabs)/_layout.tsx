import { Tabs } from 'expo-router/js-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from 'react-native-paper';
import { View } from 'react-native';
export default function TabLayout() {
  const theme = useTheme();
  const icons = { index: 'alarm', timer: 'timer-sand', stopwatch: 'timer-outline' } as const;
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.background },
        tabBarActiveTintColor: theme.colors.onSurface,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: theme.colors.elevation.level2,
          borderTopColor: theme.colors.outlineVariant,
          height: 84,
          paddingTop: 9,
          paddingBottom: 10,
        },
        tabBarLabelStyle: { fontSize: 12, marginTop: 4 },
        tabBarIcon: ({ focused }) => (
          <View
            style={{
              width: 64,
              height: 32,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: focused ? theme.colors.secondaryContainer : 'transparent',
            }}
          >
            <MaterialCommunityIcons
              name={icons[route.name as keyof typeof icons]}
              size={24}
              color={focused ? theme.colors.onSecondaryContainer : theme.colors.onSurfaceVariant}
            />
          </View>
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Alarm' }} />
      <Tabs.Screen name="timer" options={{ title: 'Timer' }} />
      <Tabs.Screen name="stopwatch" options={{ title: 'Stopwatch' }} />
    </Tabs>
  );
}
