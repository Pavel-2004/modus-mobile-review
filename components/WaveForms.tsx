import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

type WaveformProps = {
  isActive: boolean; // listening && !paused
  bars?: number;
};

export function WaveformBars({ isActive, bars = 18 }: WaveformProps) {
  const anims = useRef(Array.from({ length: bars }, () => new Animated.Value(0.35))).current;

  // “coreografía” para que no se muevan todas igual
  const sequences = useMemo(() => {
    return anims.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, {
            toValue: 1,
            duration: 280 + (i % 6) * 35,
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0.25,
            duration: 260 + (i % 5) * 30,
            useNativeDriver: true,
          }),
        ]),
      )
    );
  }, [anims]);

  useEffect(() => {
    if (isActive) {
      sequences.forEach(s => s.start());
    } else {
      sequences.forEach(s => s.stop());
      anims.forEach(v => v.setValue(0.35)); // “idle”
    }
  }, [isActive, sequences, anims]);

  return (
    <View style={wf.row}>
      {anims.map((a, idx) => {
        // escala vertical + leve variación de opacidad
        const scaleY = a.interpolate({
          inputRange: [0.25, 1],
          outputRange: [0.35, 1.15],
        });
        const opacity = a.interpolate({
          inputRange: [0.25, 1],
          outputRange: [0.45, 1],
        });

        return (
          <Animated.View
            key={idx}
            style={[
              wf.bar,
              { transform: [{ scaleY }], opacity },
            ]}
          />
        );
      })}
    </View>
  );
}

const wf = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 22,
  },
  bar: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
});
