import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

const WINDOW_W = Dimensions.get('window').width;

type ShimmerBoxProps = {
  height: number;
  width?: number | `${number}%`;
  flex?: number;
  borderRadius?: number;
  style?: ViewStyle;
};

/**
 * Single rounded placeholder with a soft horizontal shimmer (Uber/Airbnb-style).
 */
export function ShimmerBox({
  height,
  width,
  flex,
  borderRadius = 8,
  style,
}: ShimmerBoxProps) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(anim, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-WINDOW_W * 0.35, WINDOW_W * 0.35],
  });

  const baseStyle: ViewStyle = {
    height,
    borderRadius,
    backgroundColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
    ...(flex != null ? { flex } : {}),
    ...(typeof width === 'number' ? { width } : width ? { width } : {}),
  };

  return (
    <View style={[baseStyle, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { transform: [{ translateX }] },
        ]}
      >
        <LinearGradient
          colors={[
            'transparent',
            'rgba(255,255,255,0.07)',
            'rgba(255,255,255,0.14)',
            'rgba(255,255,255,0.07)',
            'transparent',
          ]}
          locations={[0, 0.35, 0.5, 0.65, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ width: WINDOW_W, height: '100%' }}
        />
      </Animated.View>
    </View>
  );
}

type ShimmerLinesProps = {
  lines?: number;
  lastLineWidth?: `${number}%`;
  gap?: number;
  style?: ViewStyle;
};

export function ShimmerLines({
  lines = 5,
  lastLineWidth = '72%',
  gap = 10,
  style,
}: ShimmerLinesProps) {
  return (
    <View style={[{ gap }, style]}>
      {Array.from({ length: lines }).map((_, i) => (
        <ShimmerBox
          key={i}
          height={14}
          width={i === lines - 1 ? lastLineWidth : '100%'}
          borderRadius={7}
        />
      ))}
    </View>
  );
}

export function ShimmerChipRow({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.chipRow}>
      {Array.from({ length: count }).map((_, i) => (
        <ShimmerBox key={i} height={32} width={72 + i * 14} borderRadius={16} />
      ))}
    </View>
  );
}

export function ShimmerActionItemRows({ rows = 3 }: { rows?: number }) {
  return (
    <View style={{ gap: 14 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={styles.actionRow}>
          <ShimmerBox height={22} width={22} borderRadius={6} />
          <View style={{ flex: 1, gap: 8 }}>
            <ShimmerBox height={14} width="100%" borderRadius={6} />
            <ShimmerBox height={12} width="55%" borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
});
