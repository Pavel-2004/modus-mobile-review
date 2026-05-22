import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GRADIENT_COLORS = ['#0A0A0A', 'rgb(4, 30, 34)', '#0A0A0A'] as const;
const GRADIENT_LOCATIONS = [0, 0.25, 0.65] as const;

type Props = {
  children: ReactNode;
};

export function AppUpdateShell({ children }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={[...GRADIENT_COLORS]}
      locations={[...GRADIENT_LOCATIONS]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.root}
    >
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerLeft}>
          <Image
            source={require('@/assets/images/logo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
        </View>
      </View>
      <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 24) }]}>{children}</View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  header: {
    paddingHorizontal: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  body: {
    flex: 1,
    paddingHorizontal: 24,
  },
});
