import { authApi } from '@/api/authApi';
import { useTranslation } from '@/hooks/useTranslation';
import { supportApi, type SupportTicket } from '@/api/supportApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Keyboard,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

const CATEGORY_IDS = ['billing', 'account', 'transcription', 'smartAssistant'] as const;
type CategoryId = (typeof CATEGORY_IDS)[number];
const API_CATEGORY: Record<CategoryId, string> = {
  billing: 'Billing',
  account: 'Account',
  transcription: 'Transcription',
  smartAssistant: 'Smart Summary',
};

export default function SupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scrollViewRef = useRef<ScrollView>(null);
  const subjectInputRef = useRef<TextInput>(null);
  const messageInputRef = useRef<TextInput>(null);
  
  const [userEmail, setUserEmail] = useState<string>('');
  const [categoryId, setCategoryId] = useState<CategoryId | ''>('');
  const [subject, setSubject] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketsError, setTicketsError] = useState<string>('');
  const [ticketsPage, setTicketsPage] = useState(1);
  const [hasNextTickets, setHasNextTickets] = useState(false);
  const [ticketsTotal, setTicketsTotal] = useState(0);
  const [hasTokenForTickets, setHasTokenForTickets] = useState<boolean | null>(null);

  useEffect(() => {
    loadUserEmail();
  }, []);

  const loadTickets = async (page: number = 1, append = false) => {
    const token = await authApi.getToken();
    if (!token) {
      setHasTokenForTickets(false);
      setTickets([]);
      setTicketsError('');
      return;
    }
    setHasTokenForTickets(true);
    try {
      setLoadingTickets(true);
      setTicketsError('');
      const data = await supportApi.getSupportTickets({ page, limit: 20 });
      setTickets((prev) => (append ? [...prev, ...data.tickets] : data.tickets));
      setHasNextTickets(data.has_next);
      setTicketsPage(page);
      if (!append) setTicketsTotal(data.total);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const friendly = !raw.trim()
        ? t('support.ticketsErrorGeneric')
        : /session|expired|log in|401|unauthorized/i.test(raw)
          ? t('support.ticketsErrorSession')
          : /500|network|fetch|connection|timeout/i.test(raw)
            ? t('support.ticketsErrorNetwork')
            : t('support.ticketsErrorGeneric');
      setTicketsError(friendly);
      if (!append) setTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => {
    if (!isLoading) loadTickets(1, false);
  }, [isLoading]);

  useFocusEffect(
    useCallback(() => {
      if (!isLoading) loadTickets(1, false);
    }, [isLoading])
  );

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
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitTicket = async () => {
    setErrorMessage('');

    // Validaciones
    if (!categoryId) {
      showAppAlert(t('common.error'), t('support.pleaseSelectCategory'));
      return;
    }

    if (!subject || !subject.trim()) {
      showAppAlert(t('common.error'), t('support.pleaseEnterSubject'));
      return;
    }

    if (!message || !message.trim()) {
      showAppAlert(t('common.error'), t('support.pleaseEnterMessage'));
      return;
    }

    const token = await authApi.getToken();
    if (!token) {
      showAppAlert(t('common.error'), t('support.signInToSubmitTicket'));
      return;
    }

    try {
      setIsSubmitting(true);

      const apiCategory = API_CATEGORY[categoryId];

      const result = await supportApi.createSupportTicket({
        category: apiCategory,
        subject: subject.trim(),
        message: message.trim(),
      });

      const successMessage = result.ticketId
        ? t('support.ticketSubmittedWithId', { ticketId: result.ticketId })
        : t('support.ticketSubmittedSuccess');

      showAppAlert(
        t('support.ticketSubmitted'),
        successMessage,
        [
          {
            text: t('common.continue'),
            onPress: () => {
              setCategoryId('');
              setSubject('');
              setMessage('');
              loadTickets(1, false);
            }
          }
        ],
        {
          icon: <Ionicons name="checkmark-circle" size={44} color="#FFFFFF" />
        }
      );
    } catch (error) {
      console.error('Error submitting ticket:', error);
      const msg = error instanceof Error ? error.message : t('support.failedToSubmitTicketGeneric');
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <AppText style={styles.loadingText}>{t('support.loadingEllipsis')}</AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: keyboardHeight + 40 }
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
                <TouchableOpacity 
                  style={styles.backButton}
                  onPress={() => router.back()}
                >
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <AppText style={styles.headerTitle}>{t('support.contactSupport')}</AppText>
              </View>
              <View style={styles.headerRight}>
                <AppText style={styles.versionText}>v1.12</AppText>
              </View>
            </View>
          </View>

          {/* My Tickets Section - Card with chevron */}
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.myTicketsRow}
              onPress={() => {
                if (hasTokenForTickets) router.push('/settings/my-tickets');
              }}
              disabled={hasTokenForTickets === false || hasTokenForTickets === null}
              activeOpacity={0.7}
            >
              <View style={styles.myTicketsLeft}>
                <Ionicons name="document-text-outline" size={18} color="#ffffff" />
                <AppText style={styles.sectionTitle}>
                  {t('support.myTicketsWithCount', {
                    count: hasTokenForTickets && !ticketsError ? ticketsTotal : 0,
                  })}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#7A7A7A" />
            </TouchableOpacity>
            {hasTokenForTickets === false && (
              <AppText style={[styles.hintText, { marginTop: 8 }]}>{t('support.signInToViewTickets')}</AppText>
            )}
          </View>

          {/* Request a refund — picker over the last 14 days of paid invoices.
              Falls back to a "no recent payments" state that points users
              back to opening a regular support ticket. */}
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.refundEntryRow}
              onPress={() => router.push('/settings/refund-request')}
              activeOpacity={0.7}
            >
              <View style={styles.refundEntryIcon}>
                <Ionicons name="cash-outline" size={20} color="#0D9488" />
              </View>
              <View style={styles.refundEntryTextCol}>
                <AppText style={styles.sectionTitle}>
                  {t('support.refundEntryTitle')}
                </AppText>
                <AppText style={styles.refundEntrySubtitle}>
                  {t('support.refundEntrySubtitle')}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#7A7A7A" />
            </TouchableOpacity>
          </View>

          {/* Support Ticket Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="help-circle-outline" size={18} color="#ffffff" />
              <AppText style={styles.sectionTitle}>{t('support.supportTicket')}</AppText>
            </View>
            
            {/* Email Field */}
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>{t('support.emailLabel')}</AppText>
              <View style={[styles.inputWrapper, styles.disabledInput]}>
                <AppTextInput
                  value={userEmail}
                  editable={false}
                  style={[styles.inputField, styles.disabledText]}
                  placeholder={t('support.yourEmail')}
                  placeholderTextColor="#7A7A7A"
                />
              </View>
            </View>

            {/* Category Selection */}
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>{t('support.category')}</AppText>
              <View style={styles.categoryContainer}>
                {CATEGORY_IDS.map((id) => (
                  <TouchableOpacity
                    key={id}
                    style={[
                      styles.categoryOption,
                      categoryId === id && styles.categoryOptionSelected
                    ]}
                    onPress={() => { setCategoryId(id); setErrorMessage(''); }}
                  >
                    <AppText
                      style={[
                        styles.categoryText,
                        categoryId === id && styles.categoryTextSelected
                      ]}
                    >
                      {t(`support.${id}`)}
                    </AppText>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Subject Field */}
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>{t('support.subject')}</AppText>
              <View style={styles.inputWrapper}>
                <AppTextInput
                  inputRef={subjectInputRef}
                  value={subject}
                  onChangeText={(text) => { setSubject(text); setErrorMessage(''); }}
                  style={styles.inputField}
                  placeholder={t('support.briefDescription')}
                  placeholderTextColor="#7A7A7A"
                  onFocus={() => {
                    setTimeout(() => {
                      subjectInputRef.current?.measure((x, y, width, height, pageX, pageY) => {
                        scrollViewRef.current?.scrollTo({ y: pageY - 100, animated: true });
                      });
                    }, 300);
                  }}
                />
              </View>
            </View>

            {/* Message Field */}
            <View style={styles.inputGroup}>
              <AppText style={styles.inputLabel}>{t('support.message')}</AppText>
              <View style={styles.inputWrapper}>
                <AppTextInput
                  inputRef={messageInputRef}
                  value={message}
                  onChangeText={(text) => { setMessage(text); setErrorMessage(''); }}
                  style={[styles.inputField, styles.messageInput]}
                  placeholder={t('support.pleaseDescribeIssue')}
                  placeholderTextColor="#7A7A7A"
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                  onFocus={() => {
                    setTimeout(() => {
                      scrollViewRef.current?.scrollToEnd({ animated: true });
                    }, 100);
                  }}
                />
              </View>
            </View>

            {errorMessage ? (
              <AppText style={styles.errorText}>{errorMessage}</AppText>
            ) : null}

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleSubmitTicket}
              disabled={isSubmitting}
            >
              <AppText style={styles.saveButtonText}>
                {isSubmitting ? t('support.submitting') : t('support.submitTicket')}
              </AppText>
            </TouchableOpacity>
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
    paddingBottom: Platform.OS === 'android' ? 100 : 0,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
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
  myTicketsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  myTicketsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refundEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  refundEntryIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(13, 148, 136, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refundEntryTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  refundEntrySubtitle: {
    color: '#7A7A7A',
    fontSize: 13,
    lineHeight: 18,
  },
  hintText: {
    color: '#7A7A7A',
    fontSize: 14,
    fontStyle: 'italic',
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
  messageInput: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
  errorText: {
    color: '#EF4444',
    fontSize: 14,
    marginBottom: 12,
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
});