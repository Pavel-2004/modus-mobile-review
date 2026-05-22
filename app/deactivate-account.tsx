import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { authApi } from '@/api/authApi';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';

export default function DeactivateAccountScreen() {
  const [deactivationReason, setDeactivationReason] = useState('');
  const [deactivationDetails, setDeactivationDetails] = useState('');
  const [understandsImpact, setUnderstandsImpact] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const router = useRouter();

  const handleClose = () => {
    router.back();
  };

  const handleContactSupport = () => {
    router.push('/contact-support');
  };

  const handleDeactivateNow = async () => {
    if (!understandsImpact) {
      showAppAlert('Error', 'Please confirm that you understand the impact of deactivating');
      return;
    }

    try {
      setIsDeactivating(true);
      
      // Get the auth token from AsyncStorage
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        showAppAlert('Error', 'Authentication token not found. Please log in again.');
        return;
      }

      const response = await fetch(`${authApi.getBaseUrl()}/api/auth/delete-account`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: deactivationReason,
          details: deactivationDetails,
        }),
      });

      if (response.ok) {
        // Clear local storage
        await AsyncStorage.multiRemove(['authToken', 'userData', 'tokenExpires']);
        
        showAppAlert(
          'Account Deactivated',
          'Your account has been deactivated. You will be redirected to the login screen.',
          [
            {
              text: 'Continue',
              onPress: () => {
                // Navigate to login screen
                router.replace('/');
              },
            },
          ]
        );
      } else {
        const errorData = await response.json();
        showAppAlert('Error', errorData.message || 'Failed to deactivate account');
      }
    } catch (error) {
      console.error('Error deactivating account:', error);
      showAppAlert('Error', 'Failed to deactivate account. Please try again.');
    } finally {
      setIsDeactivating(false);
    }
  };

  const deactivationReasons = [
    'Taking a break',
    'Privacy concerns',
    'Too expensive',
    'Missing features',
    'Switching tools'
  ];

  return (
    <View
      style={styles.container}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleClose} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <AppText style={styles.headerTitle}>Deactivate Account</AppText>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          {/* Glassmorphic Card */}
          <View style={styles.glassmorphicCard}>
            <View style={styles.cardHeader}>
              <Ionicons name="warning" size={20} color="#ef4444" />
              <AppText style={styles.cardTitle}>Before you go</AppText>
            </View>
            
            <View style={styles.impactInfo}>
              <AppText style={styles.impactText}>
                • Your meetings and transcripts will be hidden, not deleted.
              </AppText>
              <AppText style={styles.impactText}>
                • Shared links and integrations will stop working.
              </AppText>
              <AppText style={styles.impactText}>
                • You can reactivate anytime by signing back in.
              </AppText>
            </View>

            {/* Reason Selection */}
            <View style={styles.reasonSection}>
              <AppText style={styles.sectionLabel}>Why are you leaving?</AppText>
              <View style={styles.reasonOptions}>
                {deactivationReasons.map((reason) => (
                  <TouchableOpacity
                    key={reason}
                    style={[
                      styles.reasonOption,
                      deactivationReason === reason && styles.reasonOptionSelected
                    ]}
                    onPress={() => setDeactivationReason(reason)}
                  >
                    <AppText style={[
                      styles.reasonOptionText,
                      deactivationReason === reason && styles.reasonOptionTextSelected
                    ]}>
                      {reason}
                    </AppText>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Details Input */}
            <View style={styles.detailsSection}>
              <AppText style={styles.sectionLabel}>Share any details that could help us improve...</AppText>
              <AppTextInput
                placeholder="Tell us more about your experience..."
                placeholderTextColor="#7A7A7A"
                value={deactivationDetails}
                onChangeText={setDeactivationDetails}
                style={styles.detailsInput}
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Confirmation Checkbox */}
            <View style={styles.confirmationSection}>
              <TouchableOpacity
                style={styles.checkboxContainer}
                onPress={() => setUnderstandsImpact(!understandsImpact)}
              >
                <View style={styles.checkbox}>
                  {understandsImpact && (
                    <Ionicons name="checkmark" size={16} color="#ffffff" />
                  )}
                </View>
                <AppText style={styles.checkboxText}>
                  I understand the impact of deactivating
                </AppText>
              </TouchableOpacity>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionButtons}>
              <TouchableOpacity
                onPress={handleContactSupport}
                style={styles.contactSupportButton}
              >
                <AppText style={styles.contactSupportButtonText}>Contact Support</AppText>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleDeactivateNow}
                disabled={isDeactivating || !understandsImpact}
                style={[
                  styles.deactivateNowButton,
                  (!understandsImpact || isDeactivating) && styles.buttonDisabled
                ]}
              >
                <AppText style={styles.deactivateNowButtonText}>
                  {isDeactivating ? 'Deactivating...' : 'Deactivate Now'}
                </AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
  },
  placeholder: {
    width: 40,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  glassmorphicCard: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(224, 75, 75, 0.38)',
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardTitle: {
    fontSize: 18,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
  },
  impactInfo: {
    gap: 12,
  },
  impactText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 16,
    lineHeight: 24,
  },
  reasonSection: {
    marginTop: 24,
    marginBottom: 24,
  },
  sectionLabel: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  reasonOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  reasonOption: {
    backgroundColor: '#114644',
    borderWidth: .2,
    borderColor: '#D2D2D2',
    borderRadius: 4,
    padding: 14,
    flex: 1,
    minWidth: '45%',
  },
  reasonOptionSelected: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  reasonOptionText: {
    color: '#D2D2D2',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  reasonOptionTextSelected: {
    color: '#ffffff',
    fontWeight: '600',
  },
  detailsSection: {
    marginBottom: 24,
  },
  detailsInput: {
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
    padding: 16,
    color: '#ffffff',
    fontSize: 16,
    textAlignVertical: 'top',
    minHeight: 100,
  },
  confirmationSection: {
    marginBottom: 24,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
  },
  actionButtons: {
    gap: 16,
  },
  contactSupportButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactSupportButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
  },
  deactivateNowButton: {
    backgroundColor: '#dc2626',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deactivateNowButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 24,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
