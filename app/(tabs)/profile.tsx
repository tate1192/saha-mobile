import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/src/components/Badge';
import { Button } from '@/src/components/Button';
import { Card } from '@/src/components/Card';
import { Screen } from '@/src/components/Screen';
import { useAuthStore } from '@/src/auth/store';
import { AppColors, darkColors, lightColors, radius, spacing } from '@/src/theme';
import { useTheme } from '@/src/theme/ThemeProvider';
import { confirmAction } from '@/src/utils/confirm';

export default function ProfileScreen() {
  const { colors, isDark, mode, setMode } = useTheme();
  const styles = isDark ? darkStyles : lightStyles;

  const user = useAuthStore((state) => state.user);
  const tenant = useAuthStore((state) => state.tenant);
  const capabilities = useAuthStore((state) => state.capabilities);
  const logout = useAuthStore((state) => state.logout);
  const token = useAuthStore((state) => state.token);
  const queryClient = useQueryClient();

  /** Real Odoo sessions carry an `odoo-...` token; mock logins stay demo. */
  const isOdooSession = token?.startsWith('odoo-') ?? false;

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const initials = (user?.name ?? 'S')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  function confirmLogout() {
    confirmAction('Çıkış yap', 'Oturumu kapatmak istiyor musun?', () => {
      void (async () => {
        queryClient.clear();
        await logout();
        router.replace('/login');
      })();
    });
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>Hesap</Text>
            <Text style={styles.title}>Profil</Text>
          </View>
          <Pressable
            onPress={confirmLogout}
            accessibilityRole="button"
            accessibilityLabel="Çıkış yap"
            hitSlop={10}
            style={({ pressed }) => [styles.headerAction, pressed ? styles.headerActionPressed : null]}>
            <Text style={styles.headerActionText}>Çıkış</Text>
          </Pressable>
        </View>

        <Card style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.name}>{user?.name ?? 'Kullanıcı'}</Text>
            <Text style={styles.email}>{user?.email ?? '—'}</Text>
            <View style={styles.badgeRow}>
              <Badge label={tenant?.name ?? 'Tenant'} variant="primary" />
              <Badge
                label={isOdooSession ? 'Odoo oturumu' : 'Demo oturum'}
                variant={isOdooSession ? 'success' : 'warning'}
              />
            </View>
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Tenant</Text>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Kod</Text>
            <Text style={styles.kvValue}>{tenant?.code ?? '—'}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Ad</Text>
            <Text style={styles.kvValue}>{tenant?.name ?? '—'}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Sunucu</Text>
            <Text style={styles.kvValue} numberOfLines={1}>
              {tenant?.serverUrl ?? '—'}
            </Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Veritabanı</Text>
            <Text style={styles.kvValue}>{tenant?.database ?? '—'}</Text>
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Yetenekler</Text>
          <View style={styles.chipWrap}>
            {capabilities.map((capability) => (
              <View key={capability} style={styles.capability}>
                <Text style={styles.capabilityText}>{capability}</Text>
              </View>
            ))}
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Uygulama</Text>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Sürüm</Text>
            <Text style={styles.kvValue}>{version}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>API</Text>
            <Text style={styles.kvValue}>{isOdooSession ? 'v1 · Odoo' : 'v1 · demo'}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Senkron</Text>
            <Text style={styles.kvValue}>Çevrimiçi</Text>
          </View>
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Görünüm</Text>
          <View style={styles.modeRow}>
            {(
              [
                { value: 'system', label: 'Sistem' },
                { value: 'light', label: 'Açık' },
                { value: 'dark', label: 'Koyu' },
              ] as const
            ).map((option) => {
              const active = mode === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => setMode(option.value)}
                  style={[styles.modeChip, active ? styles.modeChipActive : null]}>
                  <Text style={[styles.modeText, active ? styles.modeTextActive : null]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.modeHint}>Sistem seçeneği cihazın temasını izler.</Text>
        </Card>

        <View style={styles.actions}>
          <Button
            title="Verileri yenile"
            variant="secondary"
            onPress={() => queryClient.invalidateQueries()}
          />
          <Button title="Çıkış yap" variant="danger" onPress={confirmLogout} />
        </View>

        <Text style={styles.note}>
          Giriş gerçek Odoo oturumu ile açılır; iş/form verisi
          `field_operation_mobile` modülü hazır olunca gelecek.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 120,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  headerText: {
    flexShrink: 1,
  },
  headerAction: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerText,
    backgroundColor: colors.dangerSoft,
  },
  headerActionPressed: {
    opacity: 0.7,
  },
  headerActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.dangerText,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.primaryDark,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.4,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  profileInfo: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  email: {
    fontSize: 13,
    color: colors.muted,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  kvLabel: {
    fontSize: 13,
    color: colors.muted,
  },
  kvValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  capability: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  capabilityText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primaryDark,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  modeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  modeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  modeTextActive: {
    color: colors.onPrimary,
  },
  modeHint: {
    fontSize: 11,
    color: colors.muted,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  note: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
});

const lightStyles = createStyles(lightColors);
const darkStyles = createStyles(darkColors);
