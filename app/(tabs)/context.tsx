import { ContextEditorSheet } from '@/components/ContextEditorSheet';
import { GlobalHelpMenu } from '@/components/GlobalHelpMenu';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { useContextTabActions } from '@/contexts/ContextTabActionsContext';
import { useSelectedContext } from '@/contexts/SelectedContextContext';
import { ContextItem, useContextStorage } from '@/hooks/useContextStorage';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FileTextIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const formatRelativeTime = (date: Date, t: (key: string, options?: Record<string, any>) => string): string => {
  const now = new Date().getTime();
  const diffMs = now - date.getTime();

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return t('context.justNow');

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('context.minutesAgo', { n: minutes });

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('context.hoursAgo', { n: hours });

  const days = Math.floor(hours / 24);
  if (days < 7) return t('context.daysAgo', { n: days });

  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;

  const years = Math.floor(days / 365);
  return `${years}y ago`;
};

const truncateText = (value: string, maxLength = 96) => {
  if (!value) return '';
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
};

export default function ContextManager() {
  const { t } = useTranslation();
  const {
    contexts,
    loading,
    error,
    addContext,
    updateContext,
    deleteContext,
    refreshContexts,
  } = useContextStorage();
  const { height } = useWindowDimensions();
  const { selectedContextId, setSelectedContextId } = useSelectedContext();
  //const contexts = []; // Removed for testing empty state purposes
  const insets = useSafeAreaInsets();
  const { registerOpenAddContext } = useContextTabActions();
  const selectedContext = useMemo(() => {
    return selectedContextId ? contexts.find(c => c.id === selectedContextId) || null : null;
  }, [contexts, selectedContextId]);

  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingContextId, setEditingContextId] = useState<string | null>(null);

  const editingContext = useMemo(
    () => (editingContextId ? contexts.find((c) => c.id === editingContextId) ?? null : null),
    [contexts, editingContextId]
  );

  const isCreating = formMode === 'create';
  const isEditing = formMode === 'edit';
  const lastErrorAlertRef = useRef<string | null>(null);

  // Show context error as alert (Retry / Cancel) instead of inline banner
  useEffect(() => {
    if (!error) {
      lastErrorAlertRef.current = null;
      return;
    }
    if (lastErrorAlertRef.current === error) return;
    lastErrorAlertRef.current = error;
    showAppAlert(
      t('common.error'),
      error,
      [
        { text: t('common.retry'), onPress: () => refreshContexts() },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      {
        icon: <Ionicons name="warning-outline" size={44} color="#FFFFFF" />,
      }
    );
  }, [error]);

  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formContent, setFormContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const filteredContexts = useMemo(() => {
    if (!searchQuery.trim()) return contexts;
    const query = searchQuery.toLowerCase();
    return contexts.filter(
      (context) =>
        context.name.toLowerCase().includes(query) ||
        (context.description ?? '').toLowerCase().includes(query) ||
        (context.textContent ?? '').toLowerCase().includes(query)
    );
  }, [contexts, searchQuery]);

  const resetForm = () => {
    setFormName('');
    setFormDescription('');
    setFormContent('');
  };

  const handleStartCreateContext = useCallback(() => {
    setFormMode('create');
    setEditingContextId(null);
    setFormName('');
    setFormDescription('');
    setFormContent('');
  }, []);

  useEffect(() => {
    registerOpenAddContext(handleStartCreateContext);
    return () => registerOpenAddContext(null);
  }, [registerOpenAddContext, handleStartCreateContext]);

  const handleStartEditContext = (context: ContextItem) => {
    setFormMode('edit');
    setEditingContextId(context.id);
    setFormName(context.name ?? '');
    setFormDescription(context.description ?? '');
    setFormContent(context.textContent ?? '');
  };

  const handleCancelForm = () => {
    setFormMode(null);
    setEditingContextId(null);
    setIsSaving(false);
    resetForm();
  };

  const handleSelectContext = (context: ContextItem) => {
    // Use React Context - synchronous, works immediately across all tabs
    setSelectedContextId(context.id);
    console.log('✅ Context selected:', context.id);
    showAppAlert(t('context.contextSelected'), t('context.contextActiveBody', { name: context.name }), [
        { text: t('common.continue'), onPress: () => router.replace('/'), style: 'default' }
      ]);
  };

  const handleDeleteContext = (contextId: string) => {
    showAppAlert(
      t('context.deleteContext'),
      t('context.deleteContextConfirm'),
      [
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsSaving(true);
              await deleteContext(contextId);
              if (selectedContextId === contextId) {
                setSelectedContextId(null);
              }
              showAppAlert(t('common.success'), t('context.contextDeletedSuccessfully'));
            } catch (err) {
              console.error('Error deleting context:', err);
              showAppAlert(t('common.error'), t('context.failedToDeleteContext'));
            } finally {
              setIsSaving(false);
            }
          },
        },
        { text: t('common.cancel'), style: 'cancel' },
      ],
    );
  };

  const handleSubmitForm = async () => {
    setHasAttemptedSubmit(true);
    if (!formName.trim() || !formContent.trim()) {
      showAppAlert(t('common.error'), t('context.enterContextNameAndContent'));
      return;
    }

    try {
      setIsSaving(true);
      if (isEditing && editingContextId) {
        const existingContext = contexts.find((context) => context.id === editingContextId);
        if (!existingContext) {
          showAppAlert(t('common.error'), t('context.unableToFindContext'));
          handleCancelForm();
          return;
        }

        const updatedContext: ContextItem = {
          ...existingContext,
          name: formName.trim(),
          description: formDescription.trim(),
          textContent: formContent.trim(),
        };

        const savedContext = await updateContext(updatedContext);
        if (savedContext) {
          // If this was the selected context, update it in the global context
          if (selectedContextId === savedContext.id) {
            setSelectedContextId(savedContext.id); // Refresh the selected context
          }
          showAppAlert(t('common.success'), t('context.contextUpdatedSuccessfully'));
          setHasAttemptedSubmit(false);
        }
      } else {
        const newContext: ContextItem = {
          id: Date.now().toString(),
          name: formName.trim(),
          description: formDescription.trim(),
          files: [],
          textContent: formContent.trim(),
          createdAt: new Date(),
        };

        const createdContext = await addContext(newContext);
        if (createdContext) {
          // Automatically select the newly created context
          setSelectedContextId(createdContext.id);
          showAppAlert(t('common.success'), t('context.contextCreatedSuccessfully'));
          router.replace('/(tabs)');
          setFormMode(null);
          setEditingContextId(null);
          resetForm();
          setHasAttemptedSubmit(false);
          return;
        }
      }
      handleCancelForm();
    } catch (err) {
      console.error('Error saving context:', err);
      showAppAlert(t('common.error'), t('context.failedToSaveContext'));
    } finally {
      setIsSaving(false);
      setHasAttemptedSubmit(false);
    }
  };

  const isEmpty = filteredContexts.length === 0 && !loading;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        {/* Meeting in Progress Banner */}
        {/*<MeetingBanner /> */}
        <View style={styles.loadingContent}>
          <ActivityIndicator size="large" color="#0D9488" />
          <AppText style={styles.loadingText}>{t('context.loadingContexts')}</AppText>
        </View>
        <GlobalHelpMenu />
      </View>
    );
  }


  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Meeting in Progress Banner */}
      {/* <MeetingBanner /> */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {!isEditing && (
            <View style={styles.contextsContainer}>
                <AppText style={styles.title}>
                  {isEmpty ? t('context.addContext') : t('context.yourContexts')}
                  </AppText>
         
              {isEmpty && (
                <View style={[styles.emptyStateWrapper, { minHeight: height * 0.75 - 24 }]}>
                  <FileTextIcon size={32} color="#D2D2D2" />

                  <AppText style={styles.emptyStateTitle}>
                    {t('context.noContextYet')}
                  </AppText>

                  <AppText style={styles.emptyStateSubtitle}>
                    {t('context.createContextDescription')}
                  </AppText>

                  <TouchableOpacity
                    style={styles.emptyStateButton}
                    onPress={handleStartCreateContext}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="add-outline" size={20} color="#175E5C" />
                    <AppText style={styles.emptyStateButtonText}>
                      {t('context.createContext')}
                    </AppText>
                  </TouchableOpacity>
                </View>
              )}
              {!isEmpty && (
                <View style={styles.contextsContainer}>
                  {filteredContexts.map((context) => {
                    const isSelected = selectedContextId === context.id;

                    return (
                      <View
                        key={context.id}
                        style={[
                          styles.contextRow,
                          isSelected && styles.contextRowSelected,
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.contextRowMain}
                          activeOpacity={0.85}
                          onPress={() => handleSelectContext(context)}
                        >
                          <View style={styles.contextSummary}>
                            <AppText style={styles.contextName}>{context.name}</AppText>

                            {!!context.description && (
                              <AppText style={styles.contextDescription}>
                                {truncateText(context.description, 72)}
                              </AppText>
                            )}

                            <AppText style={styles.contextMeta}>
                              {formatRelativeTime(context.createdAt, t)}
                            </AppText>
                          </View>

                          {isSelected && (
                            <Ionicons
                              name="checkmark-circle"
                              size={20}
                              color="#0D9488"
                            />
                          )}
                        </TouchableOpacity>

                        <View style={styles.contextRowActions}>
                          <Pressable
                            style={styles.contextActionButton}
                            onPress={() => handleStartEditContext(context)}
                            hitSlop={12}
                          >
                            <Ionicons name="create-outline" size={18} color="#E5E7EB" />
                          </Pressable>

                          <Pressable
                            style={styles.contextActionButton}
                            onPress={() => handleDeleteContext(context.id)}
                            hitSlop={12}
                          >
                            <Ionicons name="trash-outline" size={18} color="#F87171" />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                  </View>
              )}
          </View>
        )}

        {selectedContext && (
          <View style={[styles.card, styles.detailCard]}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <Ionicons name="information-circle-outline" size={18} color="#ffffff" />
                <AppText style={styles.titleDetail}>{t('context.contextDetails')}</AppText>
              </View>
            </View>

            <AppText style={styles.detailLabel}>{t('context.contextName')}</AppText>
            <AppText style={styles.detailValue}>{selectedContext.name || '—'}</AppText>

            <AppText style={styles.detailLabel}>{t('context.contextContent')}</AppText>
            <AppText style={[styles.detailValue, styles.detailMultiline]}>
              {selectedContext.textContent?.trim()
                ? selectedContext.textContent
                : t('context.noAdditionalNotes')}
            </AppText>

            <AppText style={styles.detailLabel}>{t('context.description')}</AppText>
            <AppText style={styles.detailValue}>
              {selectedContext.description?.trim() ? selectedContext.description : t('context.noDescriptionProvided')}
            </AppText>

            <View style={styles.filesSection}>
              <AppText style={styles.filesTitle}>{t('context.files')}</AppText>
              {selectedContext.files.length === 0 ? (
                <AppText style={styles.noFilesText}>{t('context.noFilesUploaded')}</AppText>
              ) : (
                selectedContext.files.map((file, index) => (
                  <View key={index} style={styles.fileRow}>
                    <Ionicons name="document-outline" size={18} color="#ffffff" />
                    <AppText style={styles.fileName}>{file}</AppText>
                  </View>
                ))
              )}
            </View>
          </View>
        )}

      </ScrollView>
      <GlobalHelpMenu />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <ContextEditorSheet
          visible={isCreating || isEditing}
          mode={isEditing ? 'edit' : 'create'}
          editTimestamp={editingContext ? formatRelativeTime(editingContext.createdAt, t) : undefined}
          editOriginalName={editingContext?.name}
          name={formName}
          description={formDescription}
          textContent={formContent}
          onChangeName={setFormName}
          onChangeDescription={setFormDescription}
          onChangeTextContent={setFormContent}
          onClose={handleCancelForm}
          onSubmit={handleSubmitForm}
          isSubmitting={isSaving}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  backButton: {
    padding: 8,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  loadingContent: {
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
    paddingHorizontal: 16,
  },
  headerWithBanner: {
    paddingTop: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  formHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#E5E7EB',
  },
  headerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 16,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  headerButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    lineHeight: 16,
  },
  headerButtonTextDisabled: {
    color: 'rgba(255, 255, 255, 0.35)',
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
    textAlign: 'left',
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'Outfit-Bold',
    marginTop: 20,
    marginBottom: 6,
  },
  headerRightPlaceholder: {
    width: 60,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
    gap: 18,
    marginTop: 20,
    paddingHorizontal: 16,
  },
  formScrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 18,
  },
  card: {
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: '#2D3339',
    borderRadius: 20,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '600',
    fontFamily: 'Outfit-Bold',
    lineHeight: 32,
  },
  titleDetail: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '600',
    fontFamily: 'Outfit-Medium',
    lineHeight: 30,
  },
  refreshButton: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
  },
  clearSearchButton: {
    padding: 4,
  },
  emptyStateWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
  emptyStateTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    fontFamily: 'Outfit-Medium',
  },
  
  emptyStateSubtitle: {
    color: '#EBF4F6',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
  },
  
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#F2F2F7',
  },
  
  emptyStateButtonText: {
    color: '#175E5C',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Outfit-Bold',
  },  
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: .4,
    borderColor: '#2D3339',
    backgroundColor: '#0A0A0A',
    marginBottom: 10,
  },
  contextRowSelected: {
    borderColor: '#0D9488',
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  contextRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  contextSummary: {
    flex: 1,
    gap: 4,
  },
  contextName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  contextDescription: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 18,
  },
  contextMeta: {
    color: '#9CA7B3',
    fontSize: 12,
  },
  contextRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 12,
  },
  contextActionButton: {
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  contextFormCard: {
    gap: 12,
  },
  contextFormFull: {
    marginTop: 12,
    gap: 16,
  },
  labelInputText: {
    color: '#EBF4F6',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.4,
  },
  formInput: {
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: '#ffffff',
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: 'Outfit-Regular',
  },
  formTextarea: {
    textAlignVertical: 'top',
    minHeight: 120,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 4,
  },
  formButton: {
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    gap: 10,
  },
  formSecondaryButton: {
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'transparent',
  },
  formSecondaryText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  formPrimaryButton: {
    backgroundColor: '#F2F2F7',
  },
  formPrimaryText: {
    color: '#175E5C',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    fontFamily: 'Outfit-Bold',
    paddingVertical: 3.5
  },
  detailCard: {
    gap: 10,
  },
  detailLabel: {
    color: '#9CA7B3',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  detailValue: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
  },
  detailMultiline: {
    marginTop: 2,
  },
  filesSection: {
    marginTop: 10,
    gap: 8,
  },
  filesTitle: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
  },
  noFilesText: {
    color: '#9CA7B3',
    fontSize: 13,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fileName: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(249, 115, 22, 0.12)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  errorBannerText: {
    flex: 1,
    color: '#F97316',
    fontSize: 13,
  },
  errorBannerLink: {
    color: '#F97316',
    fontSize: 13,
    fontWeight: '600',
  },
  contextsContainer: {
    marginTop: 32,
    zIndex: 1000,
  },
  inputError: {
    borderColor: '#EF4444',
    borderWidth: 0.16,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    marginTop: -8,
    fontFamily: 'Outfit-Regular',
  },
});