import { AppText } from '@/components/ui/AppText';
import { useSettings } from '@/contexts/SettingsContext';
import { useMaxWordCount } from '@/hooks/useMaxWordCount';
import { useTranslation } from '@/hooks/useTranslation';
import { UILanguage } from '@/config/i18n';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

const UI_LANGUAGE_VALUES = [
  { value: 'en' as const },
  { value: 'es' as const },
  { value: 'fr' as const },
];

export default function GeneralSettingsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const {
    maxWordCount,
    minWordCount,
    maxWordCountLimit,
    isLoading: isWordCountLoading,
    updateMaxWordCount,
  } = useMaxWordCount();
  const { uiLanguage, setUILanguage } = useSettings();
  const [sliderValue, setSliderValue] = useState(maxWordCount);
  const [translationMenuOpen, setTranslationMenuOpen] = useState(false);

  const uiLanguages = useMemo(
    () =>
      UI_LANGUAGE_VALUES.map((row) => ({
        ...row,
        label:
          row.value === 'en'
            ? t('general.englishDefault')
            : row.value === 'es'
              ? t('general.spanish')
              : t('general.french'),
      })),
    [t]
  );

  const currentTranslationLabel =
    uiLanguages.find((l) => l.value === uiLanguage)?.label ?? '';

  useEffect(() => {
    setSliderValue(maxWordCount);
  }, [maxWordCount]);

  const handleUILanguageSelect = (value: UILanguage) => {
    setUILanguage(value);
    setTranslationMenuOpen(false);
  };

  const handleBackPress = () => {
    router.back();
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
                <TouchableOpacity onPress={handleBackPress} style={styles.backButton}>
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <AppText style={styles.headerTitle}>{t('settings.general')}</AppText>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>{t('general.suggestionLength')}</AppText>
            <AppText style={styles.sectionSubtitle}>
              {t('general.suggestionLengthDescription')}
            </AppText>
            <AppText style={styles.sectionValue}>
              {Math.round(sliderValue)} {t('general.wordsMax')}
            </AppText>
            {isWordCountLoading ? (
              <ActivityIndicator size="small" color="#0D9488" style={styles.loader} />
            ) : (
              <>
                <View style={styles.sliderTrack}>
                  <Slider
                    style={styles.slider}
                    minimumValue={minWordCount}
                    maximumValue={maxWordCountLimit}
                    value={sliderValue}
                    minimumTrackTintColor="#0D9488"
                    maximumTrackTintColor="rgba(255,255,255,0.2)"
                    thumbTintColor="#0D9488"
                    step={1}
                    onValueChange={(value) => setSliderValue(value)}
                    onSlidingComplete={(value) => updateMaxWordCount(value)}
                  />
                </View>
                <View style={styles.rangeRow}>
                  <AppText style={styles.rangeText}>
                    {minWordCount} {t('general.words')}
                  </AppText>
                  <AppText style={styles.rangeText}>
                    {maxWordCountLimit} {t('general.words')}
                  </AppText>
                </View>
              </>
            )}
          </View>

          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>{t('general.translationLanguage')}</AppText>
            <AppText style={styles.sectionSubtitle}>
              {t('general.translationLanguageDescription')}
            </AppText>
            <Pressable
              style={({ pressed }) => [
                styles.dropdownTrigger,
                pressed && styles.dropdownTriggerPressed,
              ]}
              onPress={() => setTranslationMenuOpen((o) => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: translationMenuOpen }}
            >
              <AppText style={styles.dropdownTriggerLabel} numberOfLines={1}>
                {currentTranslationLabel}
              </AppText>
              <Ionicons
                name={translationMenuOpen ? 'chevron-up' : 'chevron-down'}
                size={22}
                color="#D2D2D2"
              />
            </Pressable>
            {translationMenuOpen ? (
              <View style={styles.dropdownPanel}>
                {uiLanguages.map((language) => {
                  const isSelected = language.value === uiLanguage;
                  return (
                    <TouchableOpacity
                      key={language.value}
                      style={[
                        styles.dropdownOption,
                        isSelected && styles.dropdownOptionSelected,
                      ]}
                      activeOpacity={0.8}
                      onPress={() => handleUILanguageSelect(language.value)}
                    >
                      <AppText
                        style={[
                          styles.dropdownOptionLabel,
                          isSelected && styles.dropdownOptionLabelSelected,
                        ]}
                      >
                        {language.label}
                      </AppText>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={18} color="#D2D2D2" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0A0A0A',
    flex: 1,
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
    fontSize: 13,
    color: '#9ca3af',
    lineHeight: 18,
  },
  sectionValue: {
    fontSize: 12,
    color: '#d1d5db',
    fontWeight: '500',
  },
  loader: {
    marginTop: 12,
  },
  sliderTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  slider: {
    width: '100%',
    height: 32,
  },
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rangeText: {
    fontSize: 12,
    color: '#9ca3af',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    marginTop: 4,
    gap: 12,
  },
  dropdownTriggerPressed: {
    opacity: 0.92,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  dropdownTriggerLabel: {
    flex: 1,
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '500',
  },
  dropdownPanel: {
    marginTop: 6,
    gap: 6,
    borderRadius: 8,
    overflow: 'hidden',
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  dropdownOptionSelected: {
    borderWidth: 1,
    borderColor: '#0D9488',
    backgroundColor: '#114644',
  },
  dropdownOptionLabel: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
  dropdownOptionLabelSelected: {
    color: '#ffffff',
  },
});
