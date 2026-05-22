/**
 * Read-only OCR blocks for summary cards (post-meeting + past meeting).
 * Shows each block’s stored title (from backend) with heading styling; body is transcription only.
 */

import { AppText } from '@/components/ui/AppText';
import { formatTranscriptionBlockHeading, parseTranscriptionStorageBlocks } from '@/utils/savedMeetingSuggestions';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

export function TranscriptionReadOnlyBlocks({ transcriptionText }: { transcriptionText: string }) {
  const blocks = parseTranscriptionStorageBlocks(transcriptionText);
  if (blocks.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {blocks.map((block, i) => (
        <View key={i} style={i > 0 ? styles.blockSpacer : undefined}>
          <View style={styles.titleRow}>
            <Ionicons name="scan-outline" size={16} color="rgba(255,255,255,0.45)" />
            <AppText style={styles.titleText}>{formatTranscriptionBlockHeading(block.title)}</AppText>
          </View>
          <AppText style={styles.bodyText}>{block.body}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 0,
  },
  blockSpacer: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  titleText: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#D1D5DB',
  },
});
