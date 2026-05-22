import OnboardingProgress from "@/components/onboarding/OnboardingProgress";
import { AppText } from "@/components/ui/AppText";
import Ionicons from "@expo/vector-icons/build/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { Dimensions, Image, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Props {
    onLogin: () => void;
    onSignup: () => void;
    onPrevious: () => void;
    hasSeenOnboarding?: boolean;
  }

export default function OnboardingFeatures({ onLogin, onSignup, onPrevious, hasSeenOnboarding }: Props) {
  const { width, height } = Dimensions.get('window');
 const safeInsets = useSafeAreaInsets();
 const paddingTop = safeInsets.top;
 const paddingBottom = safeInsets.bottom;
 const hideBackAndProgress = !!hasSeenOnboarding;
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
        {!hideBackAndProgress && (
          <TouchableOpacity onPress={onPrevious} style={styles.backButton}>
            <Ionicons name="chevron-back-outline" size={24} color="white" />
          </TouchableOpacity>
        )}
        <View style={[styles.imageContainer, { width: width * .95  , height: height * 0.3 }]}>
          <Image source={require('@/assets/images/onboarding/onboarding-signup.png')} style={styles.image} />
        </View>
        <AppText style={styles.title}>Get Started with Modus</AppText>
        <AppText style={styles.subtitle}>
            Create an account to start using Modus and save your sessions.
        </AppText>
        {!hideBackAndProgress && <OnboardingProgress step={2} totalSteps={3} />}
        <TouchableOpacity onPress={onSignup} style={styles.primaryButton}>
          <AppText style={styles.primaryButtonText}>Create an Account</AppText>
        </TouchableOpacity>
  
        <TouchableOpacity onPress={onLogin} style={styles.loginButton}>
          <AppText style={styles.loginButtonText}>Log In</AppText>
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
    loginButton: {
      backgroundColor: '#EBF4F6',
      borderRadius: 8,
      padding: 10,
      gap: 10,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      height: 50,
    },
    loginButtonText: {
      fontSize: 16,
      fontFamily: 'Outfit-Bold',
      lineHeight: 20,
      color: '#114644',
    },
  });