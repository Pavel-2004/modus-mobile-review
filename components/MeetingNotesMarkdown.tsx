/**
 * Read-only Markdown for user meeting notes (notepad preview expanded & minimized, recap card).
 */

import { AppText } from '@/components/ui/AppText';
import { theme } from '@/constants/Theme';
import { useMemo } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Markdown from 'react-native-markdown-display';

const ff = theme.typography.fontFamily;

export type MeetingNotesMarkdownTone = 'notepad' | 'detail' | 'editor';

export interface MeetingNotesMarkdownProps {
  markdown: string;
  placeholder: string;
  placeholderStyle?: object;
  tone?: MeetingNotesMarkdownTone;
}

export function MeetingNotesMarkdown({
  markdown,
  placeholder,
  placeholderStyle,
  tone = 'notepad',
}: MeetingNotesMarkdownProps) {
  const trimmed = (markdown ?? '').trim();
  const markdownStyles = useMemo(() => createMarkdownStyles(tone), [tone]);

  if (!trimmed) {
    return <AppText style={placeholderStyle}>{placeholder}</AppText>;
  }

  return (
    <View style={styles.container}>
      <Markdown
        style={markdownStyles}
        mergeStyle
        onLinkPress={(url) => {
          Linking.openURL(url).catch(() => {});
          return false;
        }}
      >
        {trimmed}
      </Markdown>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    flexGrow: 1,
  },
});

function createMarkdownStyles(tone: MeetingNotesMarkdownTone) {
  const isDetail = tone === 'detail';
  const isEditor = tone === 'editor';
  const bodyColor = isDetail ? '#D1D5DB' : 'rgba(255,255,255,0.85)';
  const bodySize = isDetail ? 14 : isEditor ? 16 : 15;
  const bodyLineHeight = isEditor ? 26 : 22;
  const headingColor = isDetail ? '#E5E7EB' : '#F3F4F6';

  return StyleSheet.create({
    body: {
      color: bodyColor,
      fontSize: bodySize,
      lineHeight: bodyLineHeight,
      fontFamily: ff.regular,
    },
    paragraph: {
      marginTop: 0,
      marginBottom: 10,
      fontFamily: ff.regular,
    },
    text: { fontFamily: ff.regular },
    textgroup: { fontFamily: ff.regular },
    heading1: {
      color: headingColor,
      fontSize: isDetail ? 17 : isEditor ? 19 : 18,
      fontFamily: ff.semiBold,
      marginTop: 4,
      marginBottom: 8,
    },
    heading2: {
      color: headingColor,
      fontSize: isDetail ? 16 : isEditor ? 18 : 17,
      fontFamily: ff.semiBold,
      marginTop: 12,
      marginBottom: 6,
    },
    heading3: {
      color: headingColor,
      fontSize: isDetail ? 15 : isEditor ? 17 : 16,
      fontFamily: ff.semiBold,
      marginTop: 10,
      marginBottom: 4,
    },
    heading4: {
      color: headingColor,
      fontSize: bodySize,
      fontFamily: ff.semiBold,
      marginTop: 8,
      marginBottom: 4,
    },
    heading5: {
      color: headingColor,
      fontSize: bodySize,
      fontFamily: ff.semiBold,
      marginTop: 6,
      marginBottom: 4,
    },
    heading6: {
      color: headingColor,
      fontSize: bodySize,
      fontFamily: ff.semiBold,
      marginTop: 6,
      marginBottom: 4,
    },
    strong: {
      color: isDetail ? '#F9FAFB' : 'rgba(255,255,255,0.95)',
      fontFamily: ff.semiBold,
    },
    em: {
      fontFamily: ff.regular,
      fontStyle: 'italic' as const,
    },
    s: { fontFamily: ff.regular },
    link: {
      color: '#0D9488',
      fontFamily: ff.regular,
      textDecorationLine: 'underline' as const,
    },
    blocklink: {
      color: '#0D9488',
      fontFamily: ff.regular,
    },
    list_item: {
      color: bodyColor,
      fontSize: bodySize,
      lineHeight: bodyLineHeight,
      marginBottom: 4,
      fontFamily: ff.regular,
    },
    bullet_list: { marginBottom: 8 },
    ordered_list: { marginBottom: 8 },
    bullet_list_icon: { color: bodyColor, fontFamily: ff.regular },
    ordered_list_icon: { color: bodyColor, fontFamily: ff.regular },
    code_inline: {
      backgroundColor: 'rgba(255,255,255,0.1)',
      color: 'rgba(255,255,255,0.92)',
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderRadius: 4,
      fontSize: isDetail ? 12 : isEditor ? 14 : 13,
      fontFamily: ff.regular,
    },
    code_block: {
      fontFamily: ff.regular,
      fontSize: bodySize,
      lineHeight: bodyLineHeight,
      color: bodyColor,
    },
    fence: {
      backgroundColor: 'rgba(255,255,255,0.06)',
      padding: 10,
      borderRadius: 8,
      marginVertical: 8,
      fontFamily: ff.regular,
      fontSize: bodySize,
      lineHeight: bodyLineHeight,
      color: bodyColor,
    },
    blockquote: {
      borderLeftColor: '#0D9488',
      borderLeftWidth: 3,
      paddingLeft: 12,
      marginVertical: 8,
      color: bodyColor,
      opacity: 0.9,
      fontFamily: ff.regular,
    },
    hr: {
      backgroundColor: 'rgba(255,255,255,0.15)',
      height: StyleSheet.hairlineWidth,
      marginVertical: 12,
    },
    table: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.12)',
      marginVertical: 8,
    },
    tr: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.08)',
    },
    th: {
      fontFamily: ff.semiBold,
      color: headingColor,
      padding: 8,
      fontSize: bodySize,
    },
    td: {
      fontFamily: ff.regular,
      color: bodyColor,
      padding: 8,
      fontSize: bodySize,
    },
    inline: { fontFamily: ff.regular },
    span: { fontFamily: ff.regular },
  });
}
