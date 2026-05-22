import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { localizedPersonalityQuestion } from '@/utils/personalityQuestionLabel';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import type { SSVSQuestion, SSVSSubmitRequest } from '../../api';

const SSVS_SCALE_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

const SSVS_KEY_ORDER = [
  'power',
  'achievement',
  'hedonism',
  'stimulation',
  'selfDirection',
  'universalism',
  'benevolence',
  'tradition',
  'conformity',
  'security',
] as const;

const SCALE_CIRCLE_SIZE = 28;
const SCALE_CHECK_ICON_SIZE = 14;
/** Vertical-only: amplía el dedo sin invadir la columna de los vecinos (hitSlop horizontal solaparía targets). */
const SCALE_HIT_SLOP = { top: 16, bottom: 16 } as const;

interface SSVSTestProps {
  questions: SSVSQuestion[];
  onComplete: (answers: SSVSSubmitRequest) => void;
  onBack: () => void;
  initialAnswers: Record<number, number> | null;
  onSaveDraft: (draft: Record<number, number>) => void;
  totalQuestionsAllTests: number;
  priorAnsweredCount: number;
}

export function SSVSTest({
  questions,
  onComplete,
  onBack,
  initialAnswers,
  onSaveDraft,
  totalQuestionsAllTests,
  priorAnsweredCount,
}: SSVSTestProps) {
  const { t } = useTranslation();
  const [answers, setAnswers] = useState<Record<number, number>>(initialAnswers || {});

  const sortedQuestions = useMemo(
    () =>
      [...questions].sort(
        (a, b) => SSVS_KEY_ORDER.indexOf(a.key as (typeof SSVS_KEY_ORDER)[number]) - SSVS_KEY_ORDER.indexOf(b.key as (typeof SSVS_KEY_ORDER)[number])
      ),
    [questions]
  );

  useEffect(() => {
    if (!initialAnswers || !questions.length) return;

    setAnswers(prev => {
      const merged = { ...prev };

      const hasItemFormat = Object.keys(initialAnswers).some(k => k.startsWith('item'));

      if (hasItemFormat) {
        sortedQuestions.forEach((_, index) => {
          const value = (initialAnswers as Record<string, number>)[`item${index + 1}`];
          if (value !== undefined && value !== null) {
            merged[index] = Number(value);
          }
        });
      } else {
        Object.entries(initialAnswers).forEach(([k, v]) => {
          merged[Number(k)] = Number(v);
        });
      }

      return merged;
    });
  }, [initialAnswers, questions.length, sortedQuestions]);

  const handleAnswer = (index: number, value: number) => {
    setAnswers(prev => {
      const next = { ...prev, [index]: value };
      onSaveDraft(next);
      return next;
    });
  };

  const handleSubmit = () => {
    const submitData: SSVSSubmitRequest = {
      item1: answers[0],
      item2: answers[1],
      item3: answers[2],
      item4: answers[3],
      item5: answers[4],
      item6: answers[5],
      item7: answers[6],
      item8: answers[7],
      item9: answers[8],
      item10: answers[9],
    };
    onComplete(submitData);
  };

  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === sortedQuestions.length;
  const totalAll = totalQuestionsAllTests;
  const progressPercent =
    totalAll <= 0 ? 0 : Math.min(100, Math.round(((priorAnsweredCount + answeredCount) / totalAll) * 100));
  const progressFraction = progressPercent / 100;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            onSaveDraft?.(answers);
            onBack();
          }}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <AppText style={styles.headerTitle}>{t('personality.test2')}</AppText>
        </View>
        <View style={styles.headerRight} />
      </View>

      <View style={styles.progressContainer}>
        <AppText style={styles.progressPercentLabel}>
          {t('personality.progressPercentComplete', { percent: progressPercent })}
        </AppText>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progressFraction * 100}%` }]} />
        </View>
      </View>

      <View style={styles.instructions}>
        <AppText style={styles.instructionsText}>{t('personality.ssvsInstructions')}</AppText>
      </View>

      <ScrollView
        style={styles.questionsContainer}
        contentContainerStyle={styles.questionsContent}
        showsVerticalScrollIndicator={false}
      >
        {sortedQuestions.map((question, index) => (
          <View key={question._id} style={styles.questionCard}>
            <AppText style={styles.questionText}>
              {localizedPersonalityQuestion('ssvs', question.key, question.content)}
            </AppText>

            <View style={styles.scaleContainer}>
              <View style={styles.scaleTrack}>
                {SSVS_SCALE_VALUES.map(value => {
                  const selected = answers[index] === value;
                  const d = SCALE_CIRCLE_SIZE;
                  return (
                    <TouchableOpacity
                      key={value}
                      style={styles.scaleHit}
                      hitSlop={SCALE_HIT_SLOP}
                      onPress={() => handleAnswer(index, value)}
                      activeOpacity={0.7}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <View
                        style={[
                          styles.scaleCircle,
                          { width: d, height: d, borderRadius: d / 2 },
                          selected && styles.scaleCircleSelected,
                        ]}
                      >
                        {selected ? (
                          <Ionicons name="checkmark" size={SCALE_CHECK_ICON_SIZE} color="#ffffff" />
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.sliderLabels}>
                <View style={styles.sliderLabelBox}>
                  <AppText style={styles.sliderLabelNumber}>0</AppText>
                  <AppText style={styles.sliderLabelText}>{t('personality.scaleNotImportant')}</AppText>
                </View>
                <View style={[styles.sliderLabelBox, { alignItems: 'flex-end' }]}>
                  <AppText style={styles.sliderLabelNumber}>8</AppText>
                  <AppText style={styles.sliderLabelText}>{t('personality.scaleExtremelyImportant')}</AppText>
                </View>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitButton, !allAnswered && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={!allAnswered}
        >
          <AppText style={[styles.submitButtonText, !allAnswered && styles.submitButtonTextDisabled]}>
            {allAnswered ? t('personality.continueToNextTest') : t('personality.pleaseAnswerAllQuestions')}
          </AppText>
          {allAnswered && <Ionicons name="chevron-forward" size={20} color="#ffffff" />}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  backButton: {
    padding: 8,
  },
  headerContent: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'Outfit-SemiBold',
    lineHeight: 32,
    fontWeight: '700',
    color: '#ffffff',
  },
  headerRight: {
    width: 40,
  },
  progressContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  progressPercentLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    marginBottom: 8,
  },
  progressBar: {
    height: 4,
    backgroundColor: '#114644',
    borderRadius: 2,
    overflow: 'hidden',
    shadowOffset: { width: 1, height: 1 },
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#57D6D2',
    borderRadius: 2,
  },
  instructions: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#114644',
    borderLeftWidth: 3,
    borderLeftColor: '#83FFF9',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 8,
  },
  instructionsText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: 20,
  },
  questionsContainer: {
    flex: 1,
  },
  questionsContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  questionCard: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 18,
  },
  questionText: {
    fontSize: 16,
    color: '#ffffff',
    lineHeight: 24,
    marginBottom: 20,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 16,
  },
  submitButton: {
    backgroundColor: '#0D9488',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: -3, height: -3 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 6,
  },
  submitButtonDisabled: {
    backgroundColor: '#114644',
    shadowColor: '#000000',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 3,
    elevation: -1,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  submitButtonTextDisabled: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: 'Outfit-SemiBold',
  },
  scaleContainer: {
    gap: 8,
  },
  scaleTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 6,
  },
  scaleHit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
    minHeight: 48,
    paddingVertical: 6,
  },
  scaleCircle: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleCircleSelected: {
    backgroundColor: '#0D9488',
    borderColor: '#0D9488',
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sliderLabelBox: {
    gap: 4,
    maxWidth: '45%',
  },
  sliderLabelNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  sliderLabelText: {
    fontSize: 12,
    color: '#D2D2D2',
  },
});
