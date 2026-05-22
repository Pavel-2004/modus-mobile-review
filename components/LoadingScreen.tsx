import { AppText } from '@/components/ui/AppText'
import React, { useEffect, useRef } from 'react'
import { Animated, Image, StyleSheet, View } from 'react-native'

export default function LoadingScreen() {
  const dot1 = useRef(new Animated.Value(0.3)).current
  const dot2 = useRef(new Animated.Value(0.3)).current
  const dot3 = useRef(new Animated.Value(0.3)).current

  useEffect(() => {
    const animateDot = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0.3,
            duration: 400,
            useNativeDriver: true,
          }),
        ])
      )

    Animated.parallel([
      animateDot(dot1, 0),
      animateDot(dot2, 200),
      animateDot(dot3, 400),
    ]).start()
  }, [])

  return (
    <View style={styles.container}>
      {/* Logo */}
      <View style={styles.logoWrapper}>
        <Image
          source={require('@/assets/images/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* Loading text */}
      <View style={styles.loadingWrapper}>
        <AppText style={styles.loadingText}>LOADING</AppText>

        <View style={styles.dots}>
          <Animated.Text style={[styles.dot, { opacity: dot1 }]}>.</Animated.Text>
          <Animated.Text style={[styles.dot, { opacity: dot2 }]}>.</Animated.Text>
          <Animated.Text style={[styles.dot, { opacity: dot3 }]}>.</Animated.Text>
        </View>
      </View>
    </View>
  )
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    justifyContent: 'center',
    alignItems: 'center',
  },

  logoWrapper: {
    position: 'absolute',
    top: '42%', // visual match del mockup
  },

  logo: {
    width: 210,
    height: 59,
  },

  loadingWrapper: {
    position: 'absolute',
    bottom: 64,
    flexDirection: 'row',
    alignItems: 'center',
  },

  loadingText: {
    fontSize: 12,
    letterSpacing: 2,
    color: '#E0E0E0',
    marginRight: 6,
  },

  dots: {
    flexDirection: 'row',
  },

  dot: {
    fontSize: 16,
    color: '#E0E0E0',
    marginHorizontal: 1,
  },
})

