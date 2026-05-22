import { GlobalHelpMenu } from '@/components/GlobalHelpMenu';
import { showAppAlert } from '@/components/ui/AppAlert';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { useAuthContext } from '@/contexts/AuthContext';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useTranslation } from '@/hooks/useTranslation';

const SettingsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { logout } = useAuthContext();
  const { hasProfile } = usePersonalityContext();
  const { t } = useTranslation();
  const [userEmail, setUserEmail] = useState<string>('');
  const router = useRouter();

  const settingsAccountRef = useRef<View>(null);
  const settingsPrivacyRef = useRef<View>(null);
  const settingsManageAccountRef = useRef<View>(null);
  const settingsSupportRef = useRef<View>(null);
  const settingsDocumentationRef = useRef<View>(null);

  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    loadUserEmail();
  }, []);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      'keyboardDidShow',
      (e) => {
        setKeyboardHeight(e.endCoordinates.height);
      }
    );
    const keyboardDidHideListener = Keyboard.addListener(
      'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
      }
    );
  
    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);

  const loadUserEmail = async () => {
    try {
      const userData = await AsyncStorage.getItem('userData');
      if (userData) {
        const user = JSON.parse(userData);
        if (user.email) {
          setUserEmail(user.email);
        }
      }
    } catch (error) {
      console.error('Error loading user email:', error);
    }
  };

  const handleAccountPress = () => {
    // Navigate to account screen
    router.push('/account');
  };

  const handlePrivacyPress = () => {
    // Navigate to privacy screen
    router.push('/privacy');
  };


  const handlePersonalityProfile = () => {
    if (hasProfile) {
      router.push('/personality-profile');
    } else {
      router.push('/settings/personality-assessment');
    }
  };

  const handleLogoutPress = () => {
    showAppAlert(
      t('settings.logout'),
      t('settings.logoutConfirm'),
      [
        {
          text: t('settings.logout'),
          style: 'destructive',
          onPress: async () => {
            await logout();
          },
        },
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
      ]
    );
  };

  const handleManageAccountPress = () => {
    router.push('/settings/subscription');
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header with Logo and Version */}
        <View style={[styles.header]}>
            <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
                <AppText style={styles.headerTitle}>{t('settings.settings')}</AppText>
            </View>
          </View>
        </View>
        <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
           // paddingTop: insets.top + 2,
            paddingBottom: insets.bottom + 32,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
        {/* Personality module */}
        <TouchableOpacity
          style={[styles.section, styles.personalityModuleSection]}
          onPress={handlePersonalityProfile}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <View style={styles.personalityModuleCardRow}>
            <View style={styles.personalityModuleIconWrap}>
              {hasProfile ? (
                <MaterialCommunityIcons name="brain" size={22} color="#0D9488" />
              ) : (
                <Ionicons name="sparkles" size={22} color="#0D9488" />
              )}
            </View>
            <View style={styles.personalityModuleTextCol}>
              <AppText style={styles.personalityModuleTitle}>{t('settings.personalityModule')}</AppText>
              <AppText style={styles.personalityModuleFooter}>
                {hasProfile
                  ? t('settings.personalityProfileDescription')
                  : t('settings.personalityAssessmentDescription')}
              </AppText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color="rgba(255, 255, 255, 0.6)"
              style={styles.personalityModuleChevron}
            />
          </View>
        </TouchableOpacity>

        {/* Settings Container */}
        <View style={styles.settingsContainer}>
          
          {/* Settings Options */}
          <View style={styles.settingsOptions}>
            {/* Account Row */}
            <TouchableOpacity 
            ref={settingsAccountRef}
            style={styles.optionRowButton} onPress={handleAccountPress}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="person" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.profile')}</AppText>
                    <AppText style={styles.optionSubtext}>{userEmail || t('settings.loadingEmail')}</AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Privacy Row */}
            <TouchableOpacity 
            ref={settingsPrivacyRef}
            style={styles.optionRowButton} onPress={handlePrivacyPress}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="shield" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.privacy')}</AppText>
                    <AppText style={styles.optionSubtext}>{t('settings.managePrivacy')}</AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Manage Account Row */}
            <TouchableOpacity 
            ref={settingsManageAccountRef}
              style={styles.optionRowButton} 
              onPress={handleManageAccountPress}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="card" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.manageSubscription')}</AppText>
                    <AppText style={styles.optionSubtext}>
                      {t('settings.subscriptionDetails')}
                    </AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* General Row */}
            <TouchableOpacity
              style={styles.optionRowButton}
              activeOpacity={0.8}
              onPress={() => router.push('/settings/general')}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="layers" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.general')}</AppText>
                    <AppText style={styles.optionSubtext}>
                      {t('settings.generalDetails')}
                    </AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Appearance Row */}
            <TouchableOpacity
              style={styles.optionRowButton}
              activeOpacity={0.8}
              onPress={() => router.push('/settings/appearance')}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="color-palette" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.appearance')}</AppText>
                    <AppText style={styles.optionSubtext}>
                      {t('settings.appearanceDetails')}
                    </AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Support */}
            <TouchableOpacity
              ref={settingsSupportRef}
              style={styles.optionRowButton}
              onPress={() => router.push('/settings/support')}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="help-circle" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.support')}</AppText>
                    <AppText style={styles.optionSubtext}>{t('settings.supportEmail')}</AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Documentation */}
            <TouchableOpacity
              ref={settingsDocumentationRef}
              style={styles.optionRowButton}
              activeOpacity={0.8}
              onPress={() => router.push('/guide')}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="document-text" size={20} color="#ffffff" />
                  <View>
                    <AppText style={styles.optionLabel}>{t('settings.documentation')}</AppText>
                    <AppText style={styles.optionSubtext}>{t('settings.guidesAndFaqs')}</AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
              </View>
            </TouchableOpacity>

            {/* Logout */}
            <TouchableOpacity
              style={[styles.optionRowButton]}
              activeOpacity={0.8}
              onPress={handleLogoutPress}
            >
              <View style={styles.optionRowContent}>
                <View style={styles.optionLeft}>
                  <Ionicons name="log-out-outline" size={20} color="#ef4444" />
                  <View>
                    <AppText style={[styles.optionLabel, styles.logoutText]}>{t('settings.logout')}</AppText>
                    <AppText style={styles.optionSubtext}>{t('settings.signOutOfAccount')}</AppText>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>
        </View>
      </ScrollView>
      <GlobalHelpMenu />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  scrollContent: {
    flexGrow: 1,
    gap: 18,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  personalityModuleSection: {
    marginBottom: 8,
  },
  personalityModuleCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  personalityModuleIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(13, 148, 136, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  personalityModuleTextCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  personalityModuleTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
    marginBottom: 2,
  },
  personalityModuleAction: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-Medium',
    color: '#D2D2D2',
    marginBottom: 6,
  },
  personalityModuleFooter: {
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.62)',
  },
  personalityModuleChevron: {
    flexShrink: 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    color: '#ffffff',
    fontSize: 16,
  },
  header: {
    paddingTop: 20,
    paddingHorizontal: 16,
  },
  headerWithBanner: {
    paddingTop: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  versionText: {
    color: '#999999',
    fontSize: 14,
    fontWeight: '500',
  },
  formHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  //
  section: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    marginBottom: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
  },

  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
  },
  inputWrapperCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  disabledInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  inputField: {
    flex: 1,
    fontSize: 16,
    color: '#ffffff',
  },

  disabledText: {
    color: 'rgba(255, 255, 255, 0.5)',
  },
  saveButton: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
    letterSpacing: 0,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonDisabledText: {
    color: 'rgba(255, 255, 255, 0.5)',
  },
  headerBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  headerBackText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  formHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  headerRightPlaceholder: {
    width: 60,
  },
  settingsContainer: {
    backgroundColor: '#1C1C1C',
    borderRadius: 16,
    width: '100%',
    overflow: 'hidden',
  },
  settingsHeader: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  settingsTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  settingsOptions: {
    flexDirection: 'column',
  },
  optionRowButton: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  optionRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-Medium',
    color: '#D2D2D2',
  },
  optionSubtext: {
    fontSize: 12,
    color: '#D2D2D2',
    lineHeight: 16,
    flexWrap: 'wrap',
  },
  logoutButton: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    paddingTop: 16,
  },
  logoutText: {
    color: '#ef4444',
  },
  toggle: {
    width: 30,       
    height: 18,
    borderRadius: 12,
    padding: 3,
    justifyContent: 'center',
  },
  
  toggleKnob: {
    width: 12,
    height: 12,
    borderRadius: 9,
    backgroundColor: '#1C1C1C',
  },
  
  toggleOn: {
    backgroundColor: '#0D9488',
    alignItems: 'flex-end',
  },
  toggleOff: {
    backgroundColor: '#D2D2D2',
    alignItems: 'flex-start',
  },
  toggleKnobOn: {
    backgroundColor: '#FFFFFF',
  },
  toggleKnobOff: {
    backgroundColor: '#1C1C1C',
  },
  supportContainer: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
    width: '100%',
    overflow: 'hidden',
  },
  supportHeader: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  supportTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  supportTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  supportOptions: {
    flexDirection: 'column',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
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
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    width: '100%',
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 20,
    paddingHorizontal: 10,
    paddingBottom: 16,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
    letterSpacing: 0,
  },
  backButton: {
    padding: 8,
  },
  formContainer: {
    width: '100%',
    flexShrink: 1,
  },
  formContentContainer: {
    paddingBottom: 0,
  },
  messageInputGroup: {
    marginBottom: 40,
  },
  input: {
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderRadius: 4,
    padding: 16,
    color: '#ffffff',
    fontSize: 16,
    minHeight: 50,
  },
  messageInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: 'transparent',
  },
  categoryOption: {
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  categoryOptionSelected: {
    backgroundColor: '#114644',
    borderColor: '#0D9488',
  },
  categoryText: {
    color: '#D2D2D2',
    fontSize: 14,
    fontWeight: '500',
  },
  categoryTextSelected: {
    color: '#ffffff',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#0D9488',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  submitButtonDisabled: {
    backgroundColor: 'rgba(123, 196, 127, 0.5)',
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 32,
    fontFamily: 'Outfit-SemiBold',
    color: '#ffffff',
    lineHeight: 40,
    letterSpacing: 0,
  },
});

export default SettingsScreen;
