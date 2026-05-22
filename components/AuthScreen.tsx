import AccountReadyScreen from '@/components/AccountReadyScreen';
import TermsPrivacyModal from '@/components/TermsPrivacyModal';
import { authApi } from '@/api/authApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useAuthContext } from '@/contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  /** When set (inline onboarding → auth), back leaves auth without pushing `/onboarding` on the root stack. */
  onLeaveAuth?: () => void;
}

const { width, height } = Dimensions.get('window');


export default function AuthScreen({ initialMode, onLeaveAuth }: AuthScreenProps) {
  const insets = useSafeAreaInsets();
  const [showWelcome, setShowWelcome] = useState(!initialMode);
  const [isLogin, setIsLogin] = useState(initialMode !== 'signup');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeToUserAgreement, setAgreeToUserAgreement] = useState(false);
  const [agreeToMarketingEmails, setAgreeToMarketingEmails] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showAccountReady, setShowAccountReady] = useState(false);
  
  useEffect(() => {
    if (initialMode) {
      setShowWelcome(false);
      setIsLogin(initialMode === 'login');
    }
  }, [initialMode]);

  useEffect(() => {
    if (isLogin) {
      setConfirmPassword('');
      setAgreeToUserAgreement(false);
      setAgreeToMarketingEmails(false);
    }
  }, [isLogin]);

  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false);
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState('');
  const [currentTooltip, setCurrentTooltip] = useState(0);
  const tooltipScrollViewRef = useRef<ScrollView>(null);
  
  const { login, signup, isLoading, error, clearError } = useAuthContext();

  // Load saved email on component mount
  useEffect(() => {
    const loadSavedEmail = async () => {
      try {
        const savedEmail = await AsyncStorage.getItem('rememberedEmail');
        if (savedEmail) {
          setEmail(savedEmail);
          setRememberMe(true);
        }
      } catch (error) {
        console.error('Error loading saved email:', error);
      }
    };
    loadSavedEmail();
  }, []);
 
  const goToFeatures = () => {
    if (onLeaveAuth) {
      onLeaveAuth();
      return;
    }
    router.push({
      pathname: '/onboarding',
      params: {
        step: 2,
      },
    });
  };
  

  const handleForgotPassword = async () => {
    if (!email) {
      showAppAlert('Error', 'Please enter your email address');
      return;
    }

    try {
      setForgotPasswordLoading(true);
      setForgotPasswordMessage('');
      
      const response = await fetch(`${authApi.getBaseUrl()}/api/auth/forgot-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      if (response.ok) {
        // Show success message and redirect back to sign in
        showAppAlert(
          'Reset Link Sent',
          'An email to reset your password has been sent. Please check your email and follow the instructions to reset your password.',
          [
            {
              text: 'Continue',
              onPress: () => {
                setShowForgotPassword(false);
                setForgotPasswordMessage('');
                setEmail(''); // Clear the email field
              }
            }
          ]
        );
      } else {
        const errorData = await response.json();
        setForgotPasswordMessage(errorData.message || 'Failed to send password reset email');
      }
    } catch (error) {
      console.error('Forgot password error:', error);
      setForgotPasswordMessage('Failed to send password reset email. Please try again.');
    } finally {
      setForgotPasswordLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      showAppAlert('Error', 'Please fill in all fields');
      return;
    }

    try {
      clearError();
      await login({ email, password });
      console.log('Login successful');

      // Root stack may still be on `/onboarding` from back navigation; force the main app route after auth.
      router.replace('/(tabs)');

      await AsyncStorage.removeItem('authMode');
      await AsyncStorage.setItem('hasSeenOnboarding', 'true');
      // Save email if "Remember me" is checked
      if (rememberMe) {
        try {
          await AsyncStorage.setItem('rememberedEmail', email);
          console.log('Email saved for remember me');
        } catch (error) {
          console.error('Error saving email:', error);
        }
      } else {
        // Clear saved email if "Remember me" is unchecked
        try {
          await AsyncStorage.removeItem('rememberedEmail');
          console.log('Saved email cleared');
        } catch (error) {
          console.error('Error clearing saved email:', error);
        }
      }
    } catch (error: any) {
      console.error('Login failed:', error);
      // The error will be automatically set by the useAuthContext
      // No need to redirect - the error message will be displayed
    }
  };

  const handleSignup = async () => {
    if (!email || !password || !name || !confirmPassword) {
      showAppAlert('Error', 'Please fill in all fields');
      return;
    }
    if(password.length < 6) {
      showAppAlert('Error', 'Password must be at least 6 characters long');
      return;
    }
    
    if (password !== confirmPassword) {
      showAppAlert('Error', 'Passwords do not match');
      return;
    }
  
    if (!agreeToUserAgreement) {
      showAppAlert('Error', 'Please accept the User Agreement to continue');
      return;
    }
  
    try {
      clearError();
      await signup({
        email,
        password,
        name,
        agreeToUserAgreement: true,
        agreeToMarketingEmails,
      });
      setConfirmPassword('');
      setAgreeToUserAgreement(false);
      setAgreeToMarketingEmails(false);
      console.log('Signup successful');
      await AsyncStorage.removeItem('authMode');
      await AsyncStorage.setItem('hasSeenOnboarding', 'true');
      // Show AccountReadyScreen after successful signup
      setShowAccountReady(true);
    } catch (error: any) {
      console.error('Signup failed:', error);
    }
  };
  const handleGoToDashboard = () => {
      setShowAccountReady(false);
      // The navigation to the dashboard will be handled automatically by the AuthContext
      // since isAuthenticated changed to true
  };

  if (showAccountReady) {
    return (
      <AccountReadyScreen 
        name={name}
        onGoToMeeting={handleGoToDashboard}
      />
    );
  }
  
  // Forgot Password Screen
  if (showForgotPassword) {
    return (
      <LinearGradient
        colors={['#1A1B1D', '#0E0E0F']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1.2, y: 1.2 }}
        style={styles.container}
      >
        <KeyboardAwareScrollView 
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          enableOnAndroid={true}
          enableAutomaticScroll={true}
          extraScrollHeight={20}
        >
            <View style={styles.authContainer}>

              {/* Back Button and Title */}
              <View style={{ paddingTop: insets.top + 36, gap: 12 }}>
                  <TouchableOpacity onPress={() => {
                    setShowForgotPassword(false);
                    setForgotPasswordMessage('');
                  }} style={styles.backButton}>
                  <Ionicons name="chevron-back-outline" size={24} color="white" />
                </TouchableOpacity>
                  <AppText style={styles.createAccountTitle}>Reset Password</AppText>
                </View>

              {/* Form Container Box */}
              <View style={styles.formBox}>
                {/* Forgot Password Text */}
                <View style={styles.signUpTextContainer}>
                  <View style={styles.signUpLeftSide}>
                    <Ionicons name="key-outline" size={24} color="#FFFFFF" />
                    <AppText style={styles.signUpTitle}>Reset your password</AppText>
                  </View>
                </View>
                <AppText style={styles.signUpSubtitle}>We'll send you a reset link</AppText>
                
                {forgotPasswordMessage ? (
                  <View style={[styles.messageContainer, forgotPasswordMessage.includes('sent') && styles.successMessageContainer]}>
                    <AppText style={styles.messageText}>
                      {forgotPasswordMessage}
                    </AppText>
                  </View>
                ) : null}
                
                <View style={styles.inputGroup}>
                  <AppText style={styles.inputLabel}>Email</AppText>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="mail-outline" size={20} color="#ffffff" />
                    <AppTextInput
                      placeholder="Enter your email"
                      placeholderTextColor="#B8B8B8"
                      value={email}
                      onChangeText={setEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="none"
                      autoComplete="off"
                      style={styles.inputField}
                    />
                  </View>
                </View>
                
                <TouchableOpacity
                  onPress={handleForgotPassword}
                  disabled={forgotPasswordLoading}
                  style={[styles.formPrimaryButton, forgotPasswordLoading && styles.buttonDisabled]}
                >
                  <AppText style={styles.formPrimaryButtonText}>
                    {forgotPasswordLoading ? 'Sending...' : 'Send Reset Link'}
                  </AppText>
                </TouchableOpacity>
              </View>
          </View>
        </KeyboardAwareScrollView>
      </LinearGradient>
    );
  }

  // Auth Form Screen (Login/Signup)
  return (
    <LinearGradient
      colors={['#1A1B1D', '#0E0E0F']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1.2, y: 1.2 }}
      style={styles.container}
    >
      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: (Platform.OS === 'android' ? 80 : 40) + insets.bottom }
        ]}
        keyboardShouldPersistTaps="handled"
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'android' ? 40 : 20}
        showsVerticalScrollIndicator={true}
      >
          <View style={styles.authContainer}>
            {/* Back Button and Title - Show on both login and signup */}
            {isLogin && (
                <View style={{ paddingTop: insets.top + 36, gap: 12 }}>
                  <TouchableOpacity onPress={goToFeatures} style={styles.backButton}>
                  <Ionicons name="chevron-back-outline" size={24} color="white" />
                </TouchableOpacity>
                  <AppText style={styles.createAccountTitle}>Sign in</AppText>
                </View>
              )}
            {!isLogin && (
              <View style={{ paddingTop: insets.top + 36, gap: 12 }}>
                <TouchableOpacity onPress={goToFeatures} style={styles.backButton}>
                  <Ionicons name="chevron-back-outline" size={24} color="white" />
                </TouchableOpacity>

                <AppText style={styles.createAccountTitle}>Create account</AppText>
                <AppText style={styles.createAccountSubtitle}>
                  Creating an account lets you save sessions and personalize your experience
                </AppText>
              </View>
            )}


            {error ? (
              <View style={styles.errorContainer}>
                <AppText style={styles.errorText}>{error}</AppText>
              </View>
            ) : null}
            
            {/* Form Container Box */}
            <View style={styles.formBox}>
              
              {!isLogin && (
                <View style={styles.inputGroup}>
                  <AppText style={styles.inputLabel}>Name</AppText>
                  <View style={styles.inputWrapper}>
                    <AppTextInput
                      placeholder="Your name"
                      placeholderTextColor="#7A7A7A"
                      value={name}
                      onChangeText={setName}
                      textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : undefined}
                      autoComplete="off"
                      style={styles.inputField}
                    />
                  </View>
                </View>
              )}
              
              <View style={styles.inputGroup}>
                <AppText style={styles.inputLabel}>Email Address</AppText>
              <View style={styles.inputWrapper}>
                  <AppTextInput
                    placeholder="your@email.com"
                    placeholderTextColor="#7A7A7A"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType={Platform.OS === 'ios' && !isLogin ? 'oneTimeCode' : 'emailAddress'}
                    autoComplete={Platform.OS === 'ios' && !isLogin ? 'off' : 'email'}
                    style={styles.inputField}
                  />
                </View>
              </View>
              
              <View style={styles.inputGroup}>
                <AppText style={styles.inputLabel}>Password</AppText>
              <View style={styles.inputWrapper}>
                  <AppTextInput
                    placeholder="************"
                    placeholderTextColor="#7A7A7A"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    textContentType={
                      Platform.OS === 'ios'
                        ? isLogin
                          ? 'password'
                          : 'oneTimeCode'
                        : undefined
                    }
                    autoComplete={
                      Platform.OS === 'ios' && !isLogin
                        ? 'off'
                        : isLogin
                          ? 'password'
                          : 'password-new'
                    }
                    autoCorrect={false}
                    spellCheck={false}
                    style={styles.inputField}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.showPasswordButton}
                  >
                    <AppText style={styles.showPasswordText}>
                      {showPassword ? 'Hide' : 'Show'}
                    </AppText>
                  </TouchableOpacity>
                </View>
              </View>
              
              {!isLogin && (
                <View style={styles.inputGroup}>
                  <AppText style={styles.inputLabel}>Re-enter Password</AppText>
                  <View style={styles.inputWrapper}>
                    <AppTextInput
                      placeholder="************"
                      placeholderTextColor="#7A7A7A"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : undefined}
                      autoComplete={Platform.OS === 'ios' ? 'off' : 'password-new'}
                      autoCorrect={false}
                      spellCheck={false}
                      style={styles.inputField}
                    />
                  </View>
                </View>
              )}
              
              {isLogin && (
                <View style={styles.rememberForgotRow}>
                  <TouchableOpacity
                    onPress={async () => {
                      const newRememberMe = !rememberMe;
                      setRememberMe(newRememberMe);
                      
                      // If unchecking "Remember me", clear saved email
                      if (!newRememberMe) {
                        try {
                          await AsyncStorage.removeItem('rememberedEmail');
                          console.log('Saved email cleared');
                        } catch (error) {
                          console.error('Error clearing saved email:', error);
                        }
                      }
                    }}
                    style={styles.rememberMeContainer}
                  >
                    <View style={styles.checkbox}>
                      {rememberMe && (
                        <Ionicons name="checkmark" size={16} color="#83FFF9" />
                      )}
                    </View>
                    <AppText style={styles.rememberMeText}>Remember me</AppText>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    onPress={() => setShowForgotPassword(true)}
                    style={styles.forgotPasswordButton}
                  >
                    <AppText style={styles.forgotPasswordText}>Forgot Password?</AppText>
                  </TouchableOpacity>
                </View>
              )}
              
              {/* User agreement (required) and marketing opt-in — only on signup */}
              {!isLogin && (
                <>
                  <View style={styles.termsBox}>
                    <View style={styles.termsContent}>
                      <TouchableOpacity
                        style={styles.checkbox}
                        onPress={() => setAgreeToUserAgreement(!agreeToUserAgreement)}
                      >
                        {agreeToUserAgreement && (
                          <Ionicons name="checkmark" size={16} color="#83FFF9" />
                        )}
                      </TouchableOpacity>
                      <View style={styles.termsTextContainer}>
                        <AppText style={styles.termsText}>
                          I agree to the User Agreement, including the{" "}
                          <AppText
                            style={{ color: "#83FFF9", fontWeight: "600" }}
                            onPress={() => setShowTermsModal(true)}
                          >
                            Terms & Privacy Policy
                          </AppText>
                          <AppText style={styles.termsRequiredMark}> *</AppText>
                        </AppText>
                        <AppText style={styles.termsSubtext}>Required to create an account</AppText>
                      </View>
                    </View>
                  </View>
                  <View style={[styles.termsBox, styles.marketingConsentBox]}>
                    <View style={styles.termsContent}>
                      <TouchableOpacity
                        style={styles.checkbox}
                        onPress={() => setAgreeToMarketingEmails(!agreeToMarketingEmails)}
                      >
                        {agreeToMarketingEmails && (
                          <Ionicons name="checkmark" size={16} color="#83FFF9" />
                        )}
                      </TouchableOpacity>
                      <View style={styles.termsTextContainer}>
                        <AppText style={styles.termsText}>
                          I agree to receive marketing emails (optional)
                        </AppText>
                        <AppText style={styles.termsSubtext}>
                          Product news and offers; you can unsubscribe anytime
                        </AppText>
                      </View>
                    </View>
                  </View>
                </>
              )}
              <TermsPrivacyModal
                visible={showTermsModal}
                onClose={() => setShowTermsModal(false)}
                styles={styles}
              />

              <TouchableOpacity
                onPress={isLogin ? handleLogin : handleSignup}
                disabled={isLoading}
                style={[styles.formPrimaryButton, isLoading && styles.buttonDisabled]}
              >
                <AppText style={styles.formPrimaryButtonText}>
                  {isLoading ? 'Loading...' : isLogin ? 'Sign In' : 'Continue'}
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
          
          
          {/* Bottom Sign Up Link - Fixed at bottom */}
          {isLogin && (
            <View style={styles.bottomSignUpContainer}>
              <AppText style={styles.bottomSignUpText}>New to Modus? </AppText>
              <TouchableOpacity onPress={() => setIsLogin(false)}>
                <AppText style={styles.bottomSignUpLink}>Create Account</AppText>
              </TouchableOpacity>
            </View>
          )}

          <AppText style={[styles.versionText, { paddingBottom: insets.bottom + 8 }]}>v2.3.0</AppText>
        </KeyboardAwareScrollView>
      </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  keyboardView: {
    flex: 1,
  },
  welcomeContainer: {
    flex: 1,
    padding: 20,
    paddingTop: 40,
    paddingBottom: Platform.OS === 'android' ? 40 : 20,
  },
  textSpacer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    backgroundColor: '#0A0A0A',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  versionText: {
    color: '#999999',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  tooltipsContainer: {
    width: '100%',
  },
  tooltipScrollView: {
    marginBottom: 16,
  },
  tooltipScrollContent: {
    alignItems: 'center',
  },
  tooltip: {
    alignItems: 'flex-start',
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
    minHeight: 94,
  },
  tooltipIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(131, 255, 249, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipContent: {
    flex: 1,
  },
  tooltipTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  tooltipDescription: {
    color: '#cccccc',
    fontSize: 14,
    lineHeight: 20,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  dotActive: {
    backgroundColor: '#83FFF9',
    width: 24,
  },
  decalContainer: {
    alignItems: 'center',
    paddingHorizontal: 0,
    marginTop: 12,
  },
  welcomeText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 36,
  },
  welcomeImage: {
    width: width - 40,
    height: 215,
    borderRadius: 20,
  },
  buttonContainer: {
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 20,
    gap: 8,
    backgroundColor: '#0D9488',
    borderRadius: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
  },
  secondaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 20,
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 48,
  },
  secondaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  authContainer: {
    flex: 1,
    paddingTop: 20,
    gap: 16,
  },
  authHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  authHeaderSpacious: {
    marginBottom: 32,
  },
  authHeaderLogo: {
    width: 120,
    height: 40,
  },
  welcomeBackBox: {
    padding: 17,
    height: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
    marginBottom: 8,
    justifyContent: 'center',
  },
  welcomeBackContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  welcomeBackIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(131, 255, 249, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBackTextContainer: {
    flex: 1,
  },
  welcomeBackTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 2,
  },
  welcomeBackSubtitle: {
    color: '#cccccc',
    fontSize: 14,
  },
  formBox: {
    gap: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  inputGroup: {
    gap: 8,
    alignItems: 'flex-start',
    padding: 0,
  },
  inputLabel: {
    color: '#EBF4F6',
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 0,
    alignSelf: 'stretch',
    flexGrow: 0,
    flexShrink: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontFamily: 'Outfit-Regular',
    letterSpacing: -0.4,
    lineHeight: 20,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 8,
    minHeight: 44,
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
    justifyContent: 'space-between',
  },
  inputField: {
    flex: 1,
    fontSize: 16,
    color: '#EBF4F6',
  },
  showPasswordButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  showPasswordText: {
    color: '#EBF4F6',
    fontSize: 14,
    fontWeight: '600',
  },
  formPrimaryButton: {
    backgroundColor: '#23908C',
      borderRadius: 8,
      padding: 10,
      gap: 10,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      height: 50,
  },
  formPrimaryButtonText: {
    fontSize: 16,
    fontFamily: 'Outfit-Bold',
    lineHeight: 20,
    color: '#EBF4F6',
  },
  authTitle: {
    color: '#ffffff',
    fontSize: 32,
    marginBottom: 20,
  },
  forgotTitle: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 20,
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#ffffff',
  },
  rememberForgotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  rememberMeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 4,
    backgroundColor: '#1C1C1C',
  },
  rememberMeText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
  },
  forgotPasswordButton: {
    alignSelf: 'flex-end',
  },
  forgotPasswordText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
  },
  switchButton: {
    alignItems: 'center',
    marginTop: 8,
  },
  switchText: {
    color: '#cccccc',
    fontSize: 14,
  },
  switchHighlight: {
    color: '#83FFF9',
    fontWeight: '600',
  },
  backButtonText: {
    color: '#cccccc',
    fontSize: 14,
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    padding: 12,
    borderRadius: 8,
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 14,
  },
  messageContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    padding: 12,
    borderRadius: 8,
  },
  successMessageContainer: {
    backgroundColor: 'rgba(131, 255, 249, 0.2)',
    borderColor: 'rgba(131, 255, 249, 0.3)',
  },
  messageText: {
    color: '#ffffff',
    fontSize: 14,
  },
  bottomSignUpContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    paddingBottom: Platform.OS === 'android' ? 60 : 20,
  },
  bottomSignUpText: {
    color: '#cccccc',
    fontSize: 13,
    fontWeight: '500',
  },
  bottomSignUpLink: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  // Back button and title styles
  backButtonContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 0,
    paddingTop: 8,
    gap: 8,
    width: '100%',
    height: 44,
    marginBottom: 4,
  },
  backButton: {
    position: 'absolute',
    top: 70,
    left: 4,
    backgroundColor: '#131212',
    borderRadius: 4,
    padding: 10,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  backButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  backButtonPlaceholder: {
    minWidth: 80,
  },
  createAccountTitle: {
    color: '#FFFFFF',
    fontSize: 36,
    fontFamily: 'Outfit-Medium',
    flex: 1,
    textAlign: 'center',
    marginRight: 0,
    lineHeight: 50,
  },
  // Sign up text styles
  signUpTextContainer: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginBottom: 0,
  },
  signUpLeftSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signUpTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  signUpSubtitle: {
    color: '#CCCCCC',
    fontSize: 14,
  },
  // Terms box styles
  termsBox: {
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 6,
  },
  termsContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsTextContainer: {
    flex: 1,
  },
  termsText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 2,
  },
  termsSubtext: {
    color: '#CCCCCC',
    fontSize: 12,
  },
  termsRequiredMark: {
    color: '#FF8A8A',
    fontSize: 14,
    fontWeight: '600',
  },
  marketingConsentBox: {
    marginTop: 8,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginTop: 8,
    marginBottom: 8,
  },
  formDisclaimerText: {
    color: '#CCCCCC',
    fontSize: 12,
    textAlign: 'center',
    alignSelf: 'stretch',
    marginTop: 16,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    width: '100%',
    maxHeight: '90%',
    flexShrink: 1,
  },
  modalContent: {
    backgroundColor: '#1A1B1D',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    width: '100%',
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
  },
  termsModalText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
  },
  termsModalParagraph: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '400',
    marginBottom: 16,
  },
  termsModalSectionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  createAccountSubtitle: {
    color: '#FFFFFF',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 24,
  },  
});
