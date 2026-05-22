import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableOpacity,
  View
} from 'react-native';

const PrivacyScreen: React.FC = () => {
  const [microphonePermission, setMicrophonePermission] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  useEffect(() => {
    checkMicrophonePermission();
  }, []);

  const checkMicrophonePermission = async () => {
    try {
      if (Platform.OS === 'android') {
        const hasPermission = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (hasPermission) {
          setMicrophonePermission(true);
        } else {
          const result = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
              title: 'Microphone Permission',
              message: 'Microphone access is required for meeting transcription.',
              buttonPositive: 'Allow',
            }
          );
          setMicrophonePermission(result === PermissionsAndroid.RESULTS.GRANTED);
        }
      } else {
        const { status } = await Audio.getPermissionsAsync();
        setMicrophonePermission(status === 'granted');
      }
    } catch (error) {
      console.error('Error checking microphone permission:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMicrophoneToggle = async () => {
    try {
      if (microphonePermission) {
        // If currently enabled, show alert about disabling
        showAppAlert(
          'Disable Microphone Access',
          'To disable microphone access, you need to go to your device settings and revoke the permission manually.',
          [
            { 
              text: 'Open Settings', 
              onPress: () => {
                // Open Settings
                Linking.openSettings().catch(() => {
                  setTimeout(() => {
                    showAppAlert(
                      'Unable to open Settings',
                      'Please go to Settings > Privacy & Security > Microphone and disable access for this app.',
                      [{ text: 'Continue' }],
                      {
                        icon: <Ionicons name="settings-outline" size={44} color="#FFFFFF" />
                      }
                    );
                  }, 300);
                });
              }
            },
            { text: 'Cancel', style: 'cancel' },
          ],
          {
            icon: <Ionicons name="mic-off" size={44} color="#FFFFFF" />
          }
        );
      } else {
        // If currently disabled, request permission
        let granted = false;
        if (Platform.OS === 'android') {
          const hasPermission = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
          if (hasPermission) {
            granted = true;
          } else {
            const result = await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
              {
                title: 'Microphone Permission',
                message: 'Microphone access is required for meeting transcription.',
                buttonPositive: 'Allow',
              }
            );
            granted = result === PermissionsAndroid.RESULTS.GRANTED;
          }
        } else {
          const { status } = await Audio.requestPermissionsAsync();
          granted = status === 'granted';
        }
        setMicrophonePermission(granted);
        
        if (granted) {
          showAppAlert(
            'Success', 
            'Microphone permission granted!',
            [{ text: 'Continue' }],
            {
              icon: <Ionicons name="checkmark-circle" size={44} color="#FFFFFF" />
            }
          );
        } else {
          const androidHint = Platform.OS === 'android'
            ? ' In Settings: Apps → this app → Permissions → enable Microphone.'
            : '';
          showAppAlert(
            'Permission Denied',
            'Microphone permission is required for meeting transcription. Tap "Open Settings" to go to app permissions.' + androidHint,
            [
            { 
              text: 'Open Settings', 
              onPress: () => {
                Linking.openSettings().catch(() => {
                  setTimeout(() => {
                    showAppAlert(
                      'Unable to open Settings',
                      Platform.OS === 'android'
                        ? 'Go to Settings → Apps → find this app → Permissions → enable Microphone.'
                        : 'Please go to Settings > Privacy & Security > Microphone and enable access for this app.',
                      [{ text: 'Continue' }],
                      {
                        icon: <Ionicons name="settings-outline" size={44} color="#FFFFFF" />
                      }
                    );
                  }, 300);
                });
              }
            },
              { text: 'Cancel', style: 'cancel' },
            ],
            {
              icon: <Ionicons name="warning-outline" size={44} color="#FFFFFF" />
            }
          );
        }
      }
    } catch (error) {
      console.error('Error handling microphone permission:', error);
      showAppAlert(
        'Error', 
        'Failed to update microphone permission. Please try again.',
        [{ text: 'Continue' }],
        {
          icon: <Ionicons name="alert-circle-outline" size={44} color="#FFFFFF" />
        }
      );
    }
  };

  const handleBackPress = () => {
    router.back();
  };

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
                <TouchableOpacity onPress={handleBackPress} style={styles.backButton}>
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <AppText style={styles.headerTitle}>Privacy</AppText>
              </View>
              <View style={styles.headerRight}>
                <AppText style={styles.versionText}>v1.12</AppText>
              </View>
            </View>
          </View>

          {/* Privacy Container */}
          <View style={styles.privacyContainer}>
            {/* Privacy Header */}
            <View style={styles.privacyHeader}>
              <View style={styles.privacyTitleContainer}>
                <Ionicons name="shield" size={18} color="#ffffff" />
                <AppText style={styles.privacyTitle}>Privacy Settings</AppText>
              </View>
            </View>
            
            {/* Privacy Options */}
            <View style={styles.privacyOptions}>
              {/* Microphone Permission */}
              <View style={styles.permissionItem}>
                <View style={styles.permissionInfo}>
                  <View style={styles.permissionHeader}>
                    <Ionicons name="mic" size={20} color="#ffffff" />
                    <AppText style={styles.permissionLabel}>Microphone Access</AppText>
                  </View>
                  <AppText style={styles.permissionDescription}>
                    Required for meeting transcription
                  </AppText>
                  <AppText style={styles.permissionStatus}>
                    Status: {microphonePermission ? 'Enabled' : 'Disabled'}
                  </AppText>
                </View>
                <View style={styles.permissionToggle}>
                  {isLoading ? (
                    <AppText style={styles.loadingText}>Loading...</AppText>
                  ) : (
                    <Switch
                      value={microphonePermission}
                      onValueChange={handleMicrophoneToggle}
                      trackColor={{ false: 'rgba(255, 255, 255, 0.2)', true: '#0D9488' }}
                      thumbColor={microphonePermission ? '#ffffff' : '#f4f3f4'}
                      ios_backgroundColor="rgba(255, 255, 255, 0.2)"
                    />
                  )}
                </View>
              </View>

              {/* Information Section */}
              <View style={styles.infoSection}>
                <AppText style={styles.infoTitle}>About Microphone Access</AppText>
                <AppText style={styles.infoText}>
                  • Microphone access is required for meeting transcription{'\n'}
                  • Your audio is processed locally and securely{'\n'}
                  • You can disable this permission at any time in your device settings{'\n'}
                  • Disabling microphone access will prevent meeting transcription
                </AppText>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0A0A0A',
    flex: 1,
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
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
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
  privacyContainer: {
    flex: 1,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
  },
  privacyHeader: {
    padding: 15,
  },
  privacyTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  privacyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  privacyOptions: {
    padding: 15,
    gap: 20,
  },
  permissionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    
    borderRadius: 12,
    padding: 16,
  },
  permissionInfo: {
    flex: 1,
    marginRight: 16,
  },
  permissionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  permissionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  permissionDescription: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginBottom: 4,
  },
  permissionStatus: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    fontWeight: '500',
  },
  permissionToggle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
  },
  infoSection: {
    backgroundColor: '#1C1C1C',
    borderRadius: 12,
    padding: 16,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 18,
  },
});

export default PrivacyScreen;
