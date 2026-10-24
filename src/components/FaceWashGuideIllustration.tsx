import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from 'react-native-paper';

export function FaceWashGuideIllustration() {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel="Phone upright on a stable dry surface, with the person's face, shoulders, and hands in view. Move a hand toward the face, then away."
    >
      <Svg width="100%" height={180} viewBox="0 0 320 180">
        <Rect x={4} y={4} width={312} height={172} rx={24} fill={colors.secondaryContainer} />
        <Path
          d="M24 146H108"
          stroke={colors.onSecondaryContainer}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <Rect
          x={43}
          y={41}
          width={46}
          height={103}
          rx={8}
          stroke={colors.primary}
          strokeWidth={3}
          fill={colors.surface}
        />
        <Circle cx={66} cy={49} r={3} fill={colors.primary} />
        <Path
          d="M97 64L164 32M97 128L164 151"
          stroke={colors.primary}
          strokeWidth={2}
          strokeDasharray="5 5"
        />
        <Rect
          x={160}
          y={24}
          width={137}
          height={132}
          rx={18}
          fill={colors.surface}
          stroke={colors.primary}
          strokeWidth={2}
          strokeDasharray="6 5"
        />
        <Circle
          cx={229}
          cy={59}
          r={19}
          fill={colors.primaryContainer}
          stroke={colors.onSurface}
          strokeWidth={2}
        />
        <Path
          d="M189 142V108Q190 87 211 86H246Q267 87 267 108V142M211 99V144M246 99V144"
          fill="none"
          stroke={colors.onSurface}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <Path
          d="M195 128L202 82M261 128L250 85"
          fill="none"
          stroke={colors.primary}
          strokeWidth={5}
          strokeLinecap="round"
        />
        <Circle cx={202} cy={80} r={5} fill={colors.primary} />
        <Circle cx={250} cy={82} r={5} fill={colors.primary} />
        <Path
          d="M178 95Q169 68 194 58M185 57L196 57L195 68M281 65Q292 89 278 105M277 94L275 107L287 104"
          fill="none"
          stroke={colors.primary}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}
