import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

const HOW_TO_GUIDE_BASE_URL = 'https://www.getmodus.io/how-to-guide';
const FAQ_URL = 'https://getmodus.io/faq';

const QUICK_GUIDE_ITEMS = [
  {
    id: 'listen',
    icon: 'play-circle-outline' as const,
    titleKey: 'guides.listenWhenReady',
    descKey: 'guides.listenDescription',
  },
  {
    id: 'transcript',
    icon: 'document-text-outline' as const,
    titleKey: 'guides.transcriptFocus',
    descKey: 'guides.transcriptDescription',
  },
  {
    id: 'summaries',
    icon: 'bulb-outline' as const,
    titleKey: 'guides.summaries',
    descKey: 'guides.summariesDescription',
  },
  {
    id: 'share',
    icon: 'share-social-outline' as const,
    titleKey: 'guides.shareResults',
    descKey: 'guides.shareDescription',
  },
];

const POPULAR_GUIDE_ITEMS = [
  { num: '01', hash: 'create-your-account', titleKey: 'guides.popular01Title', descKey: 'guides.popular01Description' },
  { num: '02', hash: 'get-to-know-the-interface', titleKey: 'guides.popular02Title', descKey: 'guides.popular02Description' },
  { num: '03', hash: 'start-a-meeting', titleKey: 'guides.popular03Title', descKey: 'guides.popular03Description' },
  { num: '04', hash: 'afk-mode', titleKey: 'guides.popular04Title', descKey: 'guides.popular04Description' },
  { num: '05', hash: 'use-suggestions-in-real-time', titleKey: 'guides.popular05Title', descKey: 'guides.popular05Description' },
  { num: '06', hash: 'fact-check-and-explain', titleKey: 'guides.popular06Title', descKey: 'guides.popular06Description' },
  { num: '07', hash: 'after-the-meeting', titleKey: 'guides.popular07Title', descKey: 'guides.popular07Description' },
  { num: '08', hash: 'privacy-and-control', titleKey: 'guides.popular08Title', descKey: 'guides.popular08Description' },
];

export default function GuideScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const openLink = async (url: string) => {
    await WebBrowser.openBrowserAsync(url);
  };
  const handleBackPress = () => {
    router.back();
  };

  return (
    <View
      style={[styles.container, { backgroundColor: '#0A0A0A' }]}
    >
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
        <View style={styles.header}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
              <TouchableOpacity onPress={handleBackPress} style={styles.backButton}>
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                  <AppText style={styles.headerTitle} numberOfLines={3}>
                    {t('guides.guidesAndFaqs')}
                  </AppText>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.section}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="sparkles-outline" size={18} color="#0D9488" />  
            <AppText style={styles.cardTitle}>{t('guides.quickGuide')}</AppText>
          </View>
          <AppText style={styles.cardSubtitle}>
            {t('guides.quickGuideSubtitle')}
          </AppText>

          <View style={styles.guideList}>
            {QUICK_GUIDE_ITEMS.map((item) => (
              <View key={item.id} style={styles.guideItem}>
                <View style={styles.guideIcon}>
                  <Ionicons name={item.icon} size={20} color="#D2D2D2" />
                </View>
                <View style={styles.guideTextContainer}>
                  <AppText style={styles.guideTitle}>{t(item.titleKey)}</AppText>
                  <AppText style={styles.guideDescription}>{t(item.descKey)}</AppText>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="compass-outline" size={18} color="#0D9488" />
            <AppText style={styles.cardTitle}>{t('guides.howToSetup')}</AppText>
          </View>
          <AppText style={styles.cardSubtitle}>{t('guides.tapAnyGuide')}</AppText>

          <View style={styles.guideList}>
            {POPULAR_GUIDE_ITEMS.map((item, index) => (
              <View
                key={item.hash}
                style={[
                  styles.popularItem,
                  index < POPULAR_GUIDE_ITEMS.length - 1 && styles.popularItemWithDivider,
                ]}
              >
                <View style={styles.popularText}>
                  <AppText style={styles.popularTitle}>{t(item.titleKey)}</AppText>
                  <AppText style={styles.popularDescription}>{t(item.descKey)}</AppText>
                </View>
                <TouchableOpacity
                  style={styles.popularAction}
                  onPress={() => openLink(`${HOW_TO_GUIDE_BASE_URL}#${item.hash}`)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <AppText style={styles.popularActionText}>{t('guides.openGuide')}</AppText>
                  <Ionicons name="chevron-forward" size={18} color="rgba(255, 255, 255, 0.7)" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
          <TouchableOpacity
            style={styles.faqExternalButton}
            onPress={() => openLink(FAQ_URL)}
            activeOpacity={0.8}
          >
            <AppText style={styles.faqExternalButtonText}>Open FAQ</AppText>
            <Ionicons name="open-outline" size={18} color="rgba(255, 255, 255, 0.85)" />
          </TouchableOpacity>
        </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
    paddingBottom: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  backButton: {
    padding: 8,
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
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
    gap: 16,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  cardSubtitle: {
    color: '#CCCCCC',
    fontSize: 13,
    lineHeight: 20,
  },
  guideList: {
    gap: 14,
  },
  guideItem: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  guideIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#114644',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideTextContainer: {
    flex: 1,
    gap: 4,
  },
  guideTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  guideDescription: {
    color: '#9CA7B3',
    fontSize: 12,
    lineHeight: 18,
  },
  popularItem: {
    gap: 10,
    paddingVertical: 6,
  },
  popularText: {
    gap: 6,
  },
  popularTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  popularMeta: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontWeight: '500',
  },
  popularDescription: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 19,
  },
  popularAction: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  popularActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  popularItemWithDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  helperText: {
    color: '#9CA7B3',
    fontSize: 12,
    textAlign: 'center',
  },
  faqExternalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  faqExternalButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
