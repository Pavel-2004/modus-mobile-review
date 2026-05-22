import { replaceSpeakerLabelsInText } from '@/api/meetingApi';
import { AppText } from '@/components/ui/AppText';
import { theme } from '@/constants/Theme';
import React from 'react';
import Markdown from 'react-native-markdown-display';
import { StyleSheet, View } from 'react-native';

const { fontFamily: ff } = theme.typography;

interface AINotesMarkdownProps {
  formattedAINotes: string | null | undefined;
  speakerLabels?: Record<string, string> | null;
  style?: object;
}

export function AINotesMarkdown({
  formattedAINotes,
  speakerLabels,
  style,
}: AINotesMarkdownProps) {
  if (!formattedAINotes || !formattedAINotes.trim()) {
    return (
      <View style={[styles.container, style]}>
        <AppText style={styles.emptyText}>No AI notes available yet.</AppText>
      </View>
    );
  }

  const text = replaceSpeakerLabelsInText(formattedAINotes, speakerLabels);

  return (
    <View style={[styles.container, style]}>
      <Markdown style={markdownStyles}>{text}</Markdown>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  emptyText: {
    color: '#9CA7B3',
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
    fontFamily: ff.regular,
  },
});

const markdownStyles = StyleSheet.create({
  body: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: ff.regular,
  },
  paragraph: {
    fontFamily: ff.regular,
  },
  text: {
    fontFamily: ff.regular,
  },
  textgroup: {
    fontFamily: ff.regular,
  },
  heading1: {
    color: '#E5E7EB',
    fontSize: 15,
    fontFamily: ff.bold,
    marginTop: 12,
    marginBottom: 6,
  },
  heading2: {
    color: '#E5E7EB',
    fontSize: 15,
    fontFamily: ff.bold,
    marginTop: 10,
    marginBottom: 4,
  },
  heading3: {
    color: '#E5E7EB',
    fontSize: 15,
    fontFamily: ff.bold,
    marginTop: 8,
    marginBottom: 4,
  },
  heading4: {
    color: '#E5E7EB',
    fontSize: 15,
    fontFamily: ff.bold,
    marginTop: 8,
    marginBottom: 4,
  },
  heading5: {
    color: '#E5E7EB',
    fontSize: 14,
    fontFamily: ff.bold,
    marginTop: 6,
    marginBottom: 4,
  },
  heading6: {
    color: '#E5E7EB',
    fontSize: 13,
    fontFamily: ff.bold,
    marginTop: 6,
    marginBottom: 4,
  },
  strong: {
    color: '#FFFFFF',
    fontFamily: ff.bold,
  },
  em: {
    fontFamily: ff.regular,
    fontStyle: 'italic' as const,
  },
  s: {
    fontFamily: ff.regular,
  },
  link: {
    fontFamily: ff.regular,
  },
  list_item: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 4,
    fontFamily: ff.regular,
  },
  bullet_list_icon: {
    fontFamily: ff.regular,
  },
  ordered_list_icon: {
    fontFamily: ff.regular,
  },
  bullet_list: {
    marginBottom: 8,
  },
  ordered_list: {
    marginBottom: 8,
  },
  code_inline: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    color: '#57d6d2',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 14,
    fontFamily: ff.regular,
  },
  code_block: {
    fontFamily: ff.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  fence: {
    fontFamily: ff.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  blockquote: {
    borderLeftColor: '#0D9488',
    borderLeftWidth: 4,
    paddingLeft: 12,
    marginVertical: 8,
    color: '#9CA7B3',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: ff.regular,
  },
  th: {
    fontFamily: ff.semiBold,
  },
  td: {
    fontFamily: ff.regular,
  },
  inline: {
    fontFamily: ff.regular,
  },
  span: {
    fontFamily: ff.regular,
  },
});
