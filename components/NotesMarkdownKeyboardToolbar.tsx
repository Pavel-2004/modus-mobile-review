/**
 * Keyboard accessory toolbar for the notes editor — matches Modus desktop markdown bar:
 * Bold | Italic · H1 H2 · bullet | numbered | task list. Shown above the keyboard when the
 * notes body field is focused (iOS: InputAccessoryView; Android: floated bar in NotesEditorModal).
 */

import { AppText } from '@/components/ui/AppText';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  InputAccessoryView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

export const NOTES_EDITOR_INPUT_ACCESSORY_ID = 'modusNotesMarkdownAccessory';

const BG_BAR = '#161617';
const BORDER_SUBTLE = 'rgba(255,255,255,0.1)';
const TEAL = '#0D9488';
const ICON_MUTED = 'rgba(255,255,255,0.78)';
const SEPARATOR = 'rgba(255,255,255,0.22)';

export interface MarkdownNotesToolbarBarProps {
  onBold: () => void;
  onItalic: () => void;
  onHeading1: () => void;
  onHeading2: () => void;
  onToggleBullet: () => void;
  onToggleOrdered: () => void;
  onToggleTask: () => void;
  onDismissKeyboard: () => void;
  /** Current selection formatting state from the editor. */
  active?: Partial<{
    bold: boolean;
    italic: boolean;
    h1: boolean;
    h2: boolean;
    bullet: boolean;
    ordered: boolean;
    task: boolean;
  }>;
}

function ToolbarSep() {
  return <View style={styles.separator} />;
}

export function MarkdownNotesToolbarBar({
  onBold,
  onItalic,
  onHeading1,
  onHeading2,
  onToggleBullet,
  onToggleOrdered,
  onToggleTask,
  onDismissKeyboard,
  active,
}: MarkdownNotesToolbarBarProps) {
  const isActive = (k: keyof NonNullable<MarkdownNotesToolbarBarProps['active']>) => !!active?.[k];

  const toolStyle = (pressed: boolean, active: boolean) => [
    styles.toolButton,
    (pressed || active) && styles.toolButtonPressed,
    (pressed || active) && styles.toolButtonHighlightedShape,
  ];

  return (
    <View style={styles.bar}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollInner}
        style={styles.scroll}
      >
        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('bold'))}
          onPress={onBold}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Bold"
        >
          <AppText style={styles.boldLabel}>B</AppText>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.italicPressable, ...toolStyle(pressed, isActive('italic'))]}
          onPress={onItalic}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Italic"
        >
          <AppText style={styles.italicLabel}>I</AppText>
        </Pressable>

        <ToolbarSep />

        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('h1'))}
          onPress={onHeading1}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Heading 1"
        >
          <AppText style={styles.headingLabel}>H1</AppText>
        </Pressable>
        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('h2'))}
          onPress={onHeading2}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Heading 2"
        >
          <AppText style={styles.headingLabel}>H2</AppText>
        </Pressable>

        <ToolbarSep />

        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('bullet'))}
          onPress={onToggleBullet}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Bulleted list"
        >
          <MaterialCommunityIcons name="format-list-bulleted" size={22} color={ICON_MUTED} />
        </Pressable>
        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('ordered'))}
          onPress={onToggleOrdered}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Numbered list"
        >
          <MaterialCommunityIcons name="format-list-numbered" size={22} color={ICON_MUTED} />
        </Pressable>
        <Pressable
          style={({ pressed }) => toolStyle(pressed, isActive('task'))}
          onPress={onToggleTask}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
          accessibilityLabel="Task list"
        >
          <MaterialCommunityIcons name="format-list-checks" size={22} color={ICON_MUTED} />
        </Pressable>
      </ScrollView>

      <View style={styles.rightTools}>
        <Pressable
          style={({ pressed }) => [styles.doneCircle, pressed && styles.doneCirclePressed]}
          onPress={onDismissKeyboard}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Dismiss keyboard"
        >
          <Ionicons name="checkmark" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

export function MarkdownNotesInputAccessory(props: MarkdownNotesToolbarBarProps) {
  if (Platform.OS !== 'ios') {
    return null;
  }
  return (
    <InputAccessoryView nativeID={NOTES_EDITOR_INPUT_ACCESSORY_ID}>
      <MarkdownNotesToolbarBar {...props} />
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingBottom: 10,
    paddingLeft: 8,
    paddingRight: 12,
    backgroundColor: BG_BAR,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER_SUBTLE,
  },
  scroll: {
    flexGrow: 1,
    flexShrink: 1,
    maxHeight: 44,
  },
  scrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
    gap: 2,
  },
  separator: {
    width: StyleSheet.hairlineWidth * 2,
    alignSelf: 'stretch',
    minHeight: 22,
    maxHeight: 26,
    marginHorizontal: 8,
    backgroundColor: SEPARATOR,
  },
  rightTools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginLeft: 4,
  },
  italicPressable: {
    marginLeft: 1,
  },
  toolButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  toolButtonPressed: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  /** Slightly tighter radius than base (10) so active/pressed pills feel less “pill-round” and more balanced. */
  toolButtonHighlightedShape: {
    borderRadius: 6,
  },
  boldLabel: {
    paddingHorizontal:1,
    fontSize: 18,
    fontWeight: '700',
    color: ICON_MUTED,
    fontFamily: 'Outfit-SemiBold',
  },
  italicLabel: {
    paddingHorizontal:3,
    fontSize: 19,
    fontStyle: 'italic',
    fontWeight: '600',
    color: ICON_MUTED,
    fontFamily: Platform.OS === 'ios' ? 'Times New Roman' : 'serif',
  },
  headingLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: ICON_MUTED,
    fontFamily: 'Outfit-SemiBold',
    letterSpacing: 0.2,
  },
  doneCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TEAL,
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneCirclePressed: {
    backgroundColor: '#12A594',
    borderColor: 'rgba(18, 165, 148, 0.95)',
  },
});
