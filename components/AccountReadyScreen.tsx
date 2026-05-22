import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  Dimensions, Image, StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface AccountReadyScreenProps {
  name?: string | null;
  onGoToMeeting: () => void;
}

export default function AccountReadyScreen({
  name,
  onGoToMeeting,
}: AccountReadyScreenProps) {
  const { width, height } = Dimensions.get('window');
  const insets = useSafeAreaInsets();
  const trimmedName = name?.trim();
  const greeting = trimmedName ? `You're all set, ${trimmedName}!` : `You're all set!`;
  const paddingTop = insets.top;
 const paddingBottom = insets.bottom;
  return (
    <LinearGradient
        colors={[
          '#0A0A0A', 
          'rgb(4, 30, 34)',    
          '#0A0A0A',  
        ]}
        locations={[0, 0.25, 0.65]}      
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.container, { paddingTop, paddingBottom}]}
      >
      <View style={[styles.content, { paddingTop: insets.top + 120 }]}>
        {/* Image */}
        <View style={[styles.imageContainer, { width: width * .4  , height: height * 0.15 }]}>
          <Image source={require('@/assets/images/onboarding/all-set.png')} style={styles.image} />
        </View>

        {/* Text */}
        <View style={styles.textContainer}>
          <AppText style={styles.heading}>{greeting}</AppText>
          <AppText style={styles.subtitle}>
            {t('auth.accountCreatedSubtitle')}
          </AppText>
        </View>

        {/* Button */}
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={onGoToMeeting}
          activeOpacity={0.8}
        >
          <AppText style={styles.primaryButtonText}>{t('auth.goToDashboard')}</AppText>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 32,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBackground: {
    width: 120,
    height: 120,
    borderRadius: 24,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    alignItems: 'center',
    gap: 12,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 36,
  },
  subtitle: {
    color: '#FFFFFF',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  primaryButton: {
    width: '100%',
    backgroundColor: '#0D9488',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  imageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
});
