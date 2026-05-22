import { PersonalityTestFlow } from '@/components/PersonalityTestFlow';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';

export default function PersonalityAssessmentScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { hasProfile } = usePersonalityContext();

  const handleComplete = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      router.replace('/settings');
    }
  }, [navigation, router]);

  const handleSkip = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      router.replace('/settings');
    }
  }, [navigation, router]);

  return (
    <LinearGradient
      colors={['#0A0A0A', 'rgb(4, 30, 34)', '#0A0A0A']}
      locations={[0, 0.25, 0.65]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.container}
    >
      <PersonalityTestFlow
        onComplete={handleComplete}
        onSkip={handleSkip}
        isRetake={hasProfile}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
