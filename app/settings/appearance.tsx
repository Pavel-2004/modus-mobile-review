import { AppText } from '@/components/ui/AppText';
import { useSettings } from '@/contexts/SettingsContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const FONT_SIZE_OPTIONS = [
  { label: 'Small', value: 'small' as const, size: 16, lineHeight: 22 },
  { label: 'Medium', value: 'medium' as const, size: 18, lineHeight: 24 },
  { label: 'Large', value: 'large' as const, size: 20, lineHeight: 26 },
];

export default function AppearanceSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    transcriptFontSize,
    setTranscriptFontSize,
  } = useSettings();

  const previewStyles = FONT_SIZE_OPTIONS.find(option => option.value === transcriptFontSize);

  const handleBackPress = () => {
    router.back();
  };
  return (
    <View
      style={styles.container}
    >
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
      <View style={styles.content}>
            {/* Header with Logo and Version */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
              <TouchableOpacity onPress={handleBackPress} style={styles.backButton}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </TouchableOpacity>
              <AppText style={styles.headerTitle}>Appearance</AppText>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>Font Size</AppText>
          <AppText style={styles.sectionSubtitle}>
            Adjust text size for transcripts, suggestions, fact checks, and explanations.
          </AppText>
          <View style={styles.fontSizeOptions}>
            {FONT_SIZE_OPTIONS.map(option => {
              const isActive = option.value === transcriptFontSize;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.fontSizeButton,
                    isActive && styles.fontSizeButtonActive,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setTranscriptFontSize(option.value)}
                >
                  <AppText 
                    style={[
                      styles.fontSizeButtonText,
                      isActive && styles.fontSizeButtonTextActive,
                    ]}
                  >
                    {option.label}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.previewCard}>
            <AppText style={styles.previewLabel}>Preview</AppText>
            <AppText
              style={[
                styles.previewText,
                previewStyles && {
                  fontSize: previewStyles.size,
                  lineHeight: previewStyles.lineHeight,
                },
              ]}
            >
              This is how text will appear in transcripts, suggestions, fact checks, and explanations. Changes apply instantly.
            </AppText>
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
  scrollView: {
    flex: 1,
  },
  header: {
    paddingTop: 20,
    paddingHorizontal: 10,
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '600',
    color: '#ffffff',
  },
  backButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 20,
  },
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
    gap: 10,  
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#9ca3af',
    lineHeight: 18,
  },
  fontSizeOptions: {
    flexDirection: 'row',
    gap: 10,
  },
  fontSizeButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  fontSizeButtonActive: {
    borderColor: '#0D9488',
    backgroundColor: '#114644',
  },
  fontSizeButtonText: {
    color: '#D2D2D2',
    fontWeight: '600',
  },
  fontSizeButtonTextActive: {
    color: '#ffffff',
  },
  previewCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#1C1C1C',
   
  },
  previewLabel: {
    fontSize: 12,
    color: '#9ca3af',
    marginBottom: 8,
  },
  previewText: {
    color: '#ffffff',
  },
});

