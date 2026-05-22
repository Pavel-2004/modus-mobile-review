import OnboardingProgress from "@/components/onboarding/OnboardingProgress";
import { AppText } from "@/components/ui/AppText";
import Ionicons from "@expo/vector-icons/build/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { Dimensions, Image, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function OnboardingListening({ onNext, onSkip, onPrevious }: { onNext: () => void, onSkip: () => void, onPrevious: () => void }) {
  const { width, height } = Dimensions.get('window');
 const safeInsets = useSafeAreaInsets();
 const paddingTop = safeInsets.top;
 const paddingBottom = safeInsets.bottom;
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
        <TouchableOpacity onPress={onPrevious} style={styles.backButton}>
          <Ionicons name="chevron-back-outline" size={24} color="white" />
        </TouchableOpacity>
        <View style={[styles.imageContainer, { width: width * .65  , height: height * 0.3 }]}>
          <Image source={require('@/assets/images/onboarding/onboarding-listening.png')} style={styles.image} />
        </View>
        <AppText style={styles.title}>Never feel lost in a conversation</AppText>
        <AppText style={styles.subtitle}>
        Modus only listens when you choose to start, and you can pause or stop listening at any time.
        </AppText>
        <OnboardingProgress step={1} totalSteps={3} />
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
        backgroundColor: '#0A0A0A',
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
    },    
    title: {
      fontSize: 36,
      fontFamily: 'Outfit-Bold',
      color: '#fff',
      lineHeight: 45,
      textAlign: 'center',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 18,
    },
    subtitle: {
      fontSize: 16,
      color: '#fff',
      lineHeight: 24,
      textAlign: 'center',
      justifyContent: 'center',
      alignItems: 'center',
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
    backButton: {
      position: 'absolute',
      top: 70,
      left: 24,
      backgroundColor: '#131212',
      borderRadius: 4,
      padding: 10,
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    image: {
      width: '100%',
      height: '100%',
      resizeMode: 'contain',
    },    
  });