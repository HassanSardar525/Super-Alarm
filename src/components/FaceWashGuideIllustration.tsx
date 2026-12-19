import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from 'react-native-paper';

import type { Exercise } from '../features/face-wash/challenges';

const poses = {
  arm_raises: [
    'M78 51L64 76M92 51L106 76M85 76L74 107M85 76L96 107',
    'M218 51L199 22M232 51L251 22M225 76L214 107M225 76L236 107',
  ],
  squats: ['M78 51L71 67M85 76L84 94L84 109', 'M211 67L249 70M204 84L233 89L223 109'],
  jumping_jacks: [
    'M78 51L67 76M92 51L103 76M85 76L79 107M85 76L91 107',
    'M218 51L197 22M232 51L253 22M225 76L197 107M225 76L253 107',
  ],
};

export function FaceWashGuideIllustration({ exercise }: { exercise?: Exercise }) {
  const { colors } = useTheme();
  if (exercise)
    return (
      <View
        accessible
        accessibilityLabel="Starting and ending poses, shown inside the camera frame."
      >
        <Svg width="100%" height={148} viewBox="0 0 310 130">
          <Rect x={5} y={5} width={300} height={120} rx={20} fill={colors.secondaryContainer} />
          <Path
            d="M49 20H39V111H49M121 20H131V111H121M189 20H179V111H189M261 20H271V111H261"
            fill="none"
            stroke={colors.outline}
            strokeWidth={2}
          />
          <Circle cx={85} cy={34} r={9} fill={colors.primary} />
          <Circle
            cx={exercise === 'squats' ? 222 : 225}
            cy={exercise === 'squats' ? 51 : 34}
            r={9}
            fill={colors.primary}
          />
          <Path
            d={`M85 45V76 ${exercise === 'squats' ? 'M218 61L204 84' : 'M225 45V76'} ${poses[exercise].join(' ')}`}
            stroke={colors.primary}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M145 65H164M158 59L164 65L158 71"
            stroke={colors.onSecondaryContainer}
            strokeWidth={2}
            fill="none"
          />
        </Svg>
      </View>
    );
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
