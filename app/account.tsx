import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { authApi } from '@/api/authApi';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const [userEmail, setUserEmail] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const router = useRouter();

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const userData = await AsyncStorage.getItem('userData');
      if (userData) {
        const user = JSON.parse(userData);
        if (user.email) {
          setUserEmail(user.email);
        }
        if (user.name) {
          setUserName(user.name);
        }
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setIsLoading(false);
    }
  };



  const handleSaveName = async () => {
    if (!userName.trim()) {
      showAppAlert('Error', 'Please enter a name');
      return;
    }

    try {
      setIsSaving(true);
      
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        showAppAlert('Error', 'Authentication token not found. Please log in again.');
        return;
      }

      const response = await fetch(`${authApi.getBaseUrl()}/api/auth/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: userName.trim(),
        }),
      });

      if (response.ok) {
        const userData = await AsyncStorage.getItem('userData');
        if (userData) {
          const user = JSON.parse(userData);
          user.name = userName.trim();
          await AsyncStorage.setItem('userData', JSON.stringify(user));
        }
        showAppAlert('Success', 'Name updated successfully!');
      } else {
        const errorData = await response.json();
        showAppAlert('Error', errorData.message || 'Failed to update name');
      }
    } catch (error) {
      console.error('Error saving name:', error);
      showAppAlert('Error', 'Failed to update name. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = () => {
    setShowChangePasswordModal(true);
  };

  const handleClosePasswordModal = () => {
    setShowChangePasswordModal(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleUpdatePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      showAppAlert('Error', 'Please fill in all fields');
      return;
    }

    if (newPassword !== confirmPassword) {
      showAppAlert('Error', 'New passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      showAppAlert('Error', 'New password must be at least 6 characters long');
      return;
    }

    try {
      setIsChangingPassword(true);
      
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        showAppAlert('Error', 'Authentication token not found. Please log in again.');
        return;
      }

      const response = await fetch(`${authApi.getBaseUrl()}/api/auth/change-password`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          oldPassword,
          newPassword,
        }),
      });

      if (response.ok) {
        showAppAlert('Success', 'Password updated successfully!');
        handleClosePasswordModal();
      } else {
        const errorData = await response.json();
        showAppAlert('Error', errorData.message || 'Failed to update password');
      }
    } catch (error) {
      console.error('Error changing password:', error);
      showAppAlert('Error', 'Failed to update password. Please try again.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleDeactivateAccount = () => {
    router.push('/deactivate-account');
  };

  if (isLoading) {
    return (
      <View
        style={styles.container}
      >
        <View style={styles.loadingContainer}>
          <AppText style={styles.loadingText}>Loading account...</AppText>
        </View>
      </View>
    );
  }

  return (
    <View
      style={styles.container}
    >
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          {/* Header with Logo and Version */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
                <TouchableOpacity 
                  style={styles.backButton}
                  onPress={() => router.back()}
                >
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <AppText style={styles.headerTitle}>Account</AppText>
              </View>
              <View style={styles.headerRight}>
                <AppText style={styles.versionText}>v1.12</AppText>
              </View>
            </View>
          </View>

          {/* Profile Information Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="person" size={18} color="#ffffff" />
              <AppText style={styles.sectionTitle}>Profile Information</AppText>
            </View>
            
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>Name</AppText>
              <View style={styles.inputWrapper}>
                <AppTextInput
                  placeholder="Enter your name"
                  placeholderTextColor="#7A7A7A"
                  value={userName}
                  onChangeText={setUserName}
                  style={styles.inputField}
                />
              </View>
            </View>
            
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>Email</AppText>
              <View style={[styles.inputWrapper, styles.disabledInput]}>
                <AppTextInput
                  value={userEmail}
                  editable={false}
                  style={[styles.inputField, styles.disabledText]}
                />
              </View>
            </View>
            
            <TouchableOpacity
              onPress={handleSaveName}
              disabled={isSaving}
              style={[styles.saveButton, isSaving && styles.buttonDisabled]}
            >
              <AppText style={styles.saveButtonText}>
                {isSaving ? 'Saving...' : 'Save Changes'}
              </AppText>
            </TouchableOpacity>
          </View>

          {/* Security Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield" size={18} color="#ffffff" />
              <AppText style={styles.sectionTitle}>Security</AppText>
            </View>
            
            <TouchableOpacity style={styles.optionRow} onPress={handleChangePassword}>
              <View style={styles.optionContent}>
                <Ionicons name="key" size={20} color="#ffffff" />
                <AppText style={styles.optionLabel}>Change Password</AppText>
              </View>
              <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
            </TouchableOpacity>
          </View>

          {/* Danger Zone Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="warning" size={18} color="#ef4444" />
              <AppText style={[styles.sectionTitle, styles.dangerText]}>Danger Zone</AppText>
            </View>
            
            <TouchableOpacity style={styles.dangerOption} onPress={handleDeactivateAccount}>
              <View style={styles.optionContent}>
                <Ionicons name="trash" size={20} color="#ef4444" />
                <View style={styles.optionTextContainer}>
                  <AppText style={styles.dangerOptionLabel}>Deactivate Account</AppText>
                  <AppText style={styles.dangerOptionSubtext}>Disable your account permanently</AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.6)" />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={showChangePasswordModal}
        transparent
        animationType="fade"
        onRequestClose={handleClosePasswordModal}
      >
        <View style={styles.sheetOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetContainerWrapper}
            keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
          >
            <View style={[
              styles.sheetContainer,
              { paddingBottom: Math.max(20, insets.bottom + 20) }
            ]}>
              <View style={styles.sheetHeader}>
                <AppText style={styles.sheetTitle}>Change Password</AppText>
                <TouchableOpacity onPress={handleClosePasswordModal}>
                  <Ionicons name="close" size={24} color="#ffffff" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.sheetBody}
                contentContainerStyle={styles.sheetBodyContent}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                nestedScrollEnabled={true}
              >
              <View style={styles.inputGroup}>
                <AppText style={styles.inputLabel}>Current Password</AppText>
                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={20} color="#ffffff" />
                  <AppTextInput
                    placeholder="Enter current password"
                    placeholderTextColor="#7A7A7A"
                    value={oldPassword}
                    onChangeText={setOldPassword}
                    secureTextEntry
                    style={styles.inputField}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <AppText style={styles.inputLabel}>New Password</AppText>
                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={20} color="#ffffff" />
                  <AppTextInput
                    placeholder="Enter new password"
                    placeholderTextColor="#7A7A7A"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry
                    style={styles.inputField}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <AppText style={styles.inputLabel}>Confirm New Password</AppText>
                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={20} color="#ffffff" />
                  <AppTextInput
                    placeholder="Confirm new password"
                    placeholderTextColor="#7A7A7A"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry
                    style={styles.inputField}
                  />
                </View>
              </View>

              <View style={styles.sheetButtons}>
              <TouchableOpacity
                  onPress={handleUpdatePassword}
                  disabled={isChangingPassword}
                  style={[styles.sheetPrimaryButton, isChangingPassword && styles.buttonDisabled]}
                >
                  <AppText style={styles.sheetPrimaryText}>
                    {isChangingPassword ? 'Updating...' : 'Update Password'}
                  </AppText>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleClosePasswordModal}
                  style={styles.sheetCancelButton}
                >
                  <AppText style={styles.sheetCancelText}>Cancel</AppText>
                </TouchableOpacity>
              </View>
            </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
      
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0A0A0A',
    flex: 1,
    paddingBottom: Platform.OS === 'android' ? 100 : 0,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 16,
  },
  header: {
    paddingTop: 20,
    paddingHorizontal: 10,
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#ffffff',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  versionText: {
    color: '#999999',
    fontSize: 14,
    fontWeight: '500',
  },
  section: {
    backgroundColor: '#0A0A0A',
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
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  dangerText: {
    color: '#ef4444',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#ffffff',
    fontSize: 16,
    lineHeight: 24,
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
    justifyContent: 'space-between',
    gap: 8,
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
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#ffffff',
  },
  optionSubtext: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 2,
  },
  dangerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  optionTextContainer: {
    flex: 1,
  },
  dangerOptionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#ef4444',
    marginBottom: 2,
  },
  dangerOptionSubtext: {
    fontSize: 14,
    color: 'rgba(239, 68, 68, 0.7)',
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  sheetContainerWrapper: {
    width: '100%',
    maxHeight: '90%',
  },
  sheetContainer: {
    backgroundColor: '#0A0A0A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    width: '100%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  sheetTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
  },
  sheetBody: {
    width: '100%',
  },
  sheetBodyContent: {
    gap: 16,
    paddingBottom: Platform.OS === 'android' ? 80 : 40,
  },
  sheetButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  sheetCancelButton: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: .4,
    borderColor: '#D2D2D2',
    borderRadius: 48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
  },
  sheetPrimaryButton: {
    flex: 1,
    backgroundColor: '#0D9488',
    borderRadius: 48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPrimaryText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
  },
});
