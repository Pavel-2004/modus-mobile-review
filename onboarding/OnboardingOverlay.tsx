import type { TargetRect } from '@/onboarding/onboarding.types';
import React from 'react';
import { Dimensions, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, Mask, Rect } from 'react-native-svg';

type Props = {
  rect: TargetRect | TargetRect[];
  onBackdropPress?: () => void;
  children?: React.ReactNode;
};

const { width: W, height: H } = Dimensions.get('window');

export const SpotlightOverlay: React.FC<Props> = ({ rect, onBackdropPress, children }) => {
  const rects = Array.isArray(rect) ? rect : [rect];
  
  return (
    <View style={[
      StyleSheet.absoluteFill,
      { 
        zIndex: 999999999, 
        elevation: 999999999, 
      }
    ]} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={onBackdropPress} />
      
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Mask id="mask">
            <Rect x="0" y="0" width={W} height={H} fill="white" />
            {rects.map((r, index) => (
              <Rect
                key={index}
                x={r.x - 8}
                y={r.y - 8}
                width={r.width + 16}
                height={r.height + 16}
                rx={16}
                ry={16}
                fill="black"
              />
            ))}
          </Mask>
        </Defs>
        {/* Dark overlay */}
        <Rect x="0" y="0" width={W} height={H} fill="rgba(10, 10, 12, 0.88)" mask="url(#mask)" />
        
        {/* Spotlight border around cutouts */}
        {rects.map((r, index) => (
          <Rect
            key={`border-${index}`}
            x={r.x - 10}
            y={r.y - 10}
            width={r.width + 20}
            height={r.height + 20}
            rx={18}
            ry={18}
            fill="none"
            stroke="rgba(123, 196, 127, 0.3)"
            strokeWidth={2}
          />
        ))}
      </Svg>
      {children}
    </View>
  );
};

export const spotlightStyles = StyleSheet.create({
  arrow: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 14,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#1A1B1D',
    opacity: 0.9,
  },
});
