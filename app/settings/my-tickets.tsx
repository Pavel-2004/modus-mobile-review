import { supportApi, type SupportTicket } from '@/api/supportApi';
import { authApi } from '@/api/authApi';
import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';

export default function MyTicketsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketsError, setTicketsError] = useState<string>('');
  const [ticketsPage, setTicketsPage] = useState(1);
  const [hasNextTickets, setHasNextTickets] = useState(false);
  const [hasTokenForTickets, setHasTokenForTickets] = useState<boolean | null>(null);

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
    loadTickets(1, false);
  }, []);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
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
                <AppText style={styles.headerTitle}>{t('support.myTickets')}</AppText>
              </View>
            </View>
          </View>

          {/* Tickets List Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={18} color="#ffffff" />
              <AppText style={styles.sectionTitle}>{t('support.myTickets')}</AppText>
            </View>
            {(loadingTickets && tickets.length === 0) || hasTokenForTickets === null ? (
              <AppText style={styles.hintText}>{t('support.loadingTickets')}</AppText>
            ) : hasTokenForTickets === false ? (
              <AppText style={styles.hintText}>{t('support.signInToViewTickets')}</AppText>
            ) : ticketsError ? (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle-outline" size={32} color="#7A7A7A" style={styles.errorIcon} />
                <AppText style={styles.errorText}>{ticketsError}</AppText>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={() => loadTickets(1, false)}
                  disabled={loadingTickets}
                >
                  <AppText style={styles.retryButtonText}>{t('support.tryAgain')}</AppText>
                </TouchableOpacity>
              </View>
            ) : tickets.length === 0 ? (
              <AppText style={styles.hintText}>{t('support.noSupportTicketsYet')}</AppText>
            ) : (
              <>
                {tickets.map((t) => (
                  <View key={t.id} style={styles.ticketCard}>
                    <View style={styles.ticketRow}>
                      <AppText style={styles.ticketId}>{t.ticketId}</AppText>
                      {t.category ? (
                        <View style={styles.ticketCategoryBadge}>
                          <AppText style={styles.ticketCategoryText}>{t.category}</AppText>
                        </View>
                      ) : null}
                    </View>
                    <AppText style={styles.ticketSubject} numberOfLines={1}>
                      {t.subject}
                    </AppText>
                    <AppText style={styles.ticketDate}>
                      {new Date(t.createdAt).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </AppText>
                  </View>
                ))}
                {hasNextTickets && (
                  <TouchableOpacity
                    style={styles.loadMoreButton}
                    onPress={() => loadTickets(ticketsPage + 1, true)}
                    disabled={loadingTickets}
                  >
                    <AppText style={styles.loadMoreText}>
                      {loadingTickets ? t('support.loadingEllipsis') : t('recentSessions.loadMore')}
                    </AppText>
                  </TouchableOpacity>
                )}
              </>
            )}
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
  hintText: {
    color: '#7A7A7A',
    fontSize: 14,
    fontStyle: 'italic',
  },
  ticketCard: {
    backgroundColor: '#1C1C1C',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  ticketId: {
    color: '#0D9488',
    fontSize: 14,
    fontWeight: '600',
  },
  ticketCategoryBadge: {
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ticketCategoryText: {
    color: '#0D9488',
    fontSize: 12,
    fontWeight: '500',
  },
  ticketSubject: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '500',
    marginBottom: 4,
  },
  ticketDate: {
    color: '#7A7A7A',
    fontSize: 12,
  },
  loadMoreButton: {
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  loadMoreText: {
    color: '#0D9488',
    fontSize: 14,
    fontWeight: '600',
  },
  errorContainer: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  errorIcon: {
    marginBottom: 12,
  },
  errorText: {
    color: '#D2D2D2',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  retryButton: {
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0D9488',
  },
  retryButtonText: {
    color: '#0D9488',
    fontSize: 15,
    fontWeight: '600',
  },
});
