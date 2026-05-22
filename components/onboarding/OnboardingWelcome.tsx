import OnboardingProgress from "@/components/onboarding/OnboardingProgress";
import { AppText } from "@/components/ui/AppText";
import { LinearGradient } from "expo-linear-gradient";
import { Dimensions, Image, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function OnboardingWelcome({ onNext, onSkip, onPrevious }: { onNext: () => void, onSkip: () => void, onPrevious: () => void }) {
  const { width, height } = Dimensions.get('window');
  const safeInsets = useSafeAreaInsets();
  const paddingTop = safeInsets.top;
  const paddingBottom = safeInsets.bottom;
    return (
      <LinearGradient
        colors={[
          '#0A0A0A', 
          'rgba(3, 22, 25, 0.97)',    
          '#0A0A0A',  
        ]}
        locations={[0, 0.25, 0.65]}      
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.container, { paddingTop, paddingBottom}]}
      >
        <View style={[styles.imageContainer, { width: width * .9 , height: height * 0.45 }]}>
          <Image source={require('@/assets/images/onboarding/onboarding1.png')} style={styles.image} />
        </View>
        <AppText style={styles.title}>Welcome to Modus</AppText>
        <AppText style={styles.subtitle}>
          Modus is designed to support you during everyday conversations.
        </AppText>
        <OnboardingProgress step={0} totalSteps={3} />
        <TouchableOpacity onPress={onNext} style={styles.primaryButton}>
          <AppText style={styles.primaryButtonText}>Continue</AppText>
        </TouchableOpacity>
  
        <TouchableOpacity onPress={onSkip}>
          <AppText style={styles.skip}>Skip</AppText>
        </TouchableOpacity>
      </LinearGradient>
    );
  }

  const styles = StyleSheet.create({
    container: {
      paddingHorizontal: 24,
      paddingTop: 55,
      paddingBottom: 32,
      backgroundColor: '#0A0A0A',
      flex: 1,
      alignItems: 'center',
      gap: 24,
    },    
    title: {
      fontSize: 36,
      fontFamily: 'Outfit-Bold',
      color: '#fff',
      lineHeight: 45,
    },
    subtitle: {
      fontSize: 16,
      color: '#fff',
      lineHeight: 24,
      textAlign: 'center',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },
    primaryButton: {
      backgroundColor: '#23908C',
      borderRadius: 8,
      padding: 10,
      gap: 10,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      height: 50,
    },
    skip: {
      fontSize: 16,
      color: '#fff',
    },
    primaryButtonText: {
      fontSize: 16,
      fontFamily: 'Outfit-Bold',
      lineHeight: 20,
      color: '#EBF4F6',
    },
    imageContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
    },
    
    image: {
      width: '100%',
      height: '100%',
    },    
  });