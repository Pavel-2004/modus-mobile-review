import { AppText } from '@/components/ui/AppText';
import { useAuthContext } from '@/contexts/AuthContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useContextTabActions } from '@/contexts/ContextTabActionsContext';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, useSegments } from 'expo-router';
import React, { useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Stack screens that show app version top-right — hide help so it does not cover the version. */
const HIDE_HELP_ROUTES = [
  '/account',
  '/privacy',
  '/guide',
  '/deactivate-account',
  '/personality-profile',
  '/meeting-details',
  '/settings/support',
  '/settings/general',
  '/settings/appearance',
  '/settings/my-tickets',
] as const;

function normalizePath(pathname: string | undefined): string {
  if (!pathname) return '';
  const p = pathname.trim().replace(/\/$/, '');
  const withSlash = p.startsWith('/') ? p : `/${p}`;
  return withSlash || '/';
}

function shouldHideHelpForPath(pathname: string | undefined): boolean {
  const p = normalizePath(pathname);
  if (!p || p === '/') return false;
  return HIDE_HELP_ROUTES.some((route) => p === route || p.startsWith(`${route}/`));
}

function isContextTabRoute(pathname: string | undefined, segments: string[]): boolean {
  const p = normalizePath(pathname);
  if (p === '/context' || p.endsWith('/context')) return true;
  return segments.some((s) => s === 'context');
}

export type GlobalHelpMenuProps = {
  /** Shown immediately to the left of the help icon (same row, top-right), e.g. Past Sessions drafts. */
  beforeHelp?: ReactNode;
};

/**
 * Top-right help control: opens a small menu for Documentation and Support (ChatMX-style).
 */
export function GlobalHelpMenu({ beforeHelp }: GlobalHelpMenuProps = {}) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuthContext();
  const pathname = usePathname();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { triggerOpenAddContext } = useContextTabActions();

  const hideOnThisScreen = useMemo(() => {
    const fromRouter = shouldHideHelpForPath(pathname);
    const nonGroup = segments.filter((s) => !s.startsWith('('));
    const fromSegments = shouldHideHelpForPath(`/${nonGroup.join('/')}`);
    return fromRouter || fromSegments;
  }, [pathname, segments]);

  const showAddContextWithHelp = useMemo(
    () => isContextTabRoute(pathname, segments) && !hideOnThisScreen,
    [pathname, segments, hideOnThisScreen],
  );

  if (!isAuthenticated) {
    return null;
  }

  if (hideOnThisScreen) {
    return null;
  }

  const goGuide = () => {
    setOpen(false);
    router.push('/guide');
  };

  const goSupport = () => {
    setOpen(false);
    router.push('/settings/support');
  };

  const triggerTop = insets.top + 6;
  const menuTop = triggerTop + 42;

  return (
    <>
      <View style={[styles.topRightBar, { top: triggerTop, right: 14 }]}>
        {beforeHelp}
        {showAddContextWithHelp ? (
          <Pressable
            onPress={triggerOpenAddContext}
            style={({ pressed }) => [styles.addContextTrigger, pressed && styles.addContextTriggerPressed]}
            accessibilityRole="button"
            accessibilityLabel={t('context.addContext')}
            hitSlop={8}
          >
            <Ionicons name="add-outline" size={22} color="#D7E9ED" />
            <AppText style={styles.addContextTriggerText}>{t('context.addContext')}</AppText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.helpTrigger, pressed && styles.helpTriggerPressed]}
          accessibilityRole="button"
          accessibilityLabel="Help, documentation and support"
          hitSlop={8}
        >
          <Ionicons name="help-circle-outline" size={28} color="#D7E9ED" />
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={[styles.menuWrap, { top: menuTop, right: 14 }]} pointerEvents="box-none">
            <Pressable onPress={(e) => e.stopPropagation()} style={styles.menuCard}>
              <TouchableOpacity style={styles.menuRow} onPress={goGuide} activeOpacity={0.7}>
                <Ionicons name="document-text-outline" size={22} color="#D7E9ED" />
                <View style={styles.menuTextCol}>
                  <AppText style={styles.menuTitle}>{t('settings.documentation')}</AppText>
                  <AppText style={styles.menuSubtitle}>{t('settings.guidesAndFaqs')}</AppText>
                </View>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.45)" />
              </TouchableOpacity>
              <View style={styles.menuDivider} />
              <TouchableOpacity style={styles.menuRow} onPress={goSupport} activeOpacity={0.7}>
                <Ionicons name="headset-outline" size={22} color="#D7E9ED" />
                <View style={styles.menuTextCol}>
                  <AppText style={styles.menuTitle}>{t('settings.support')}</AppText>
                  <AppText style={styles.menuSubtitle}>{t('settings.helpMenuSupportSubtitle')}</AppText>
                </View>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.45)" />
              </TouchableOpacity>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  topRightBar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  addContextTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(215, 233, 237, 0.25)',
  },
  addContextTriggerPressed: {
    opacity: 0.85,
  },
  addContextTriggerText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D7E9ED',
  },
  helpTrigger: {
    padding: 4,
  },
  helpTriggerPressed: {
    opacity: 0.85,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  menuWrap: {
    position: 'absolute',
    alignItems: 'flex-end',
  },
  menuCard: {
    width: 280,
    maxWidth: '88%',
    backgroundColor: '#0A0A0A',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(215, 233, 237, 0.35)',
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  menuTextCol: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  menuSubtitle: {
    marginTop: 2,
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginHorizontal: 12,
  },
});
