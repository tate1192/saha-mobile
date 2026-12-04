import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/src/api/client';
import { authenticate, listDatabases as fetchDatabases } from '@/src/api/odoo';
import { normalizeServerUrl } from '@/src/utils/url';
import { Button } from '@/src/components/Button';
import { Field, Input } from '@/src/components/Field';
import { useAuthStore } from '@/src/auth/store';
import { DEMO_MODE } from '@/src/config';
import { AppColors, darkColors, lightColors, radius, shadow, spacing } from '@/src/theme';
import { useTheme } from '@/src/theme/ThemeProvider';

type Step = 'server' | 'database' | 'credentials';

const DEMO_SERVER = 'https://musteri-a.example.com';
const DEMO_DATABASE = 'musteri_a';
const DEMO_EMAIL = 'saha@example.com';
const DEMO_PASSWORD = 'demo';

export default function LoginScreen() {
  const token = useAuthStore((state) => state.token);
  const login = useAuthStore((state) => state.login);
  const adopt = useAuthStore((state) => state.adopt);
  const { colors, isDark } = useTheme();
  const styles = isDark ? darkStyles : lightStyles;

  const [step, setStep] = useState<Step>('server');
  const [serverUrl, setServerUrl] = useState(DEMO_MODE ? DEMO_SERVER : '');
  const [databases, setDatabases] = useState<string[]>([]);
  const [database, setDatabase] = useState(DEMO_MODE ? DEMO_DATABASE : '');
  const [email, setEmail] = useState(DEMO_MODE ? DEMO_EMAIL : '');
  const [password, setPassword] = useState(DEMO_MODE ? DEMO_PASSWORD : '');
  const [loading, setLoading] = useState(false);
  const [dbLoading, setDbLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (token) {
    return <Redirect href="/(tabs)/jobs" />;
  }

  async function loadDatabases() {
    setError(null);
    const value = normalizeServerUrl(serverUrl);
    if (!value) {
      setError('Sunucu adresi zorunlu.');
      return;
    }
    setServerUrl(value);

    setDbLoading(true);
    setNotice(null);
    try {
      const list = await fetchDatabases(value);
      setDatabases(list);
      if (list.length > 0 && !list.includes(database)) setDatabase(list[0]);
    } catch (caught) {
      // Listing is disabled on most production servers; the user types the
      // database name by hand instead of being stuck on this step.
      setDatabases([]);
      setNotice(caught instanceof Error ? caught.message : 'Veritabanı listesi alınamadı.');
    } finally {
      setDbLoading(false);
      setStep('database');
    }
  }

  function continueToCredentials() {
    setError(null);
    if (!database.trim()) {
      setError('Veritabanı adı zorunlu.');
      return;
    }
    setStep('credentials');
  }

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const session = await authenticate({ serverUrl, database, email, password });
      await adopt(session);
      router.replace('/(tabs)/jobs');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  }

  async function demoLogin() {
    setServerUrl(DEMO_SERVER);
    setDatabase(DEMO_DATABASE);
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError(null);
    setLoading(true);
    try {
      await login({
        serverUrl: DEMO_SERVER,
        database: DEMO_DATABASE,
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        deviceName: 'Demo cihaz',
      });
      router.replace('/(tabs)/jobs');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  }

  const stepIndex = step === 'server' ? 1 : step === 'database' ? 2 : 3;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <SafeAreaView style={styles.hero} edges={['top', 'left', 'right']}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>S</Text>
        </View>
        <Text style={styles.brand}>Saha</Text>
        <Text style={styles.brandSub}>Softteknik saha operasyon</Text>
      </SafeAreaView>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.formArea}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.progressRow}>
              {[1, 2, 3].map((index) => (
                <View
                  key={index}
                  style={[styles.progressDot, index <= stepIndex ? styles.progressDotActive : null]}
                />
              ))}
            </View>
            <Text style={styles.eyebrow}>Adım {stepIndex} / 3</Text>

            {step === 'server' ? (
              <>
                <Text style={styles.title}>Sunucuya bağlan</Text>
                <Text style={styles.subtitle}>Odoo sunucunun adresini gir.</Text>

                <Field label="Sunucu adresi" required>
                  <Input
                    value={serverUrl}
                    onChangeText={setServerUrl}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    placeholder="https://musteri-a.example.com"
                  />
                </Field>

                {error ? <Text style={styles.error}>{error}</Text> : null}

                <Button
                  title="Devam"
                  onPress={() => void loadDatabases()}
                  loading={dbLoading}
                  style={styles.submit}
                />
                {DEMO_MODE ? (
                  <Button
                    title="Demo olarak gir"
                    variant="secondary"
                    disabled={loading}
                    onPress={() => void demoLogin()}
                  />
                ) : null}
              </>
            ) : null}

            {step === 'database' ? (
              <>
                <Text style={styles.title}>Veritabanı seç</Text>
                <Text style={styles.subtitle}>
                  {serverUrl.replace(/^https?:\/\//, '')} üzerindeki veritabanı.
                </Text>

                {notice ? <Text style={styles.notice}>{notice}</Text> : null}

                {databases.length > 0 ? (
                  <View style={styles.databaseList}>
                    {databases.map((name) => {
                      const active = name === database;
                      return (
                        <Pressable
                          key={name}
                          onPress={() => setDatabase(name)}
                          accessibilityRole="radio"
                          accessibilityLabel={name}
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.databaseOption,
                            active ? styles.databaseOptionActive : null,
                          ]}>
                          <Text
                            style={[
                              styles.databaseOptionText,
                              active ? styles.databaseOptionTextActive : null,
                            ]}>
                            {name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.helper}>
                    Veritabanı listesi alınamadı; adı elle girebilirsin.
                  </Text>
                )}

                <Field label="Veritabanı adı" required>
                  <Input
                    value={database}
                    onChangeText={setDatabase}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="musteri_a"
                  />
                </Field>

                {error ? <Text style={styles.error}>{error}</Text> : null}

                <View style={styles.row}>
                  <Button
                    title="Geri"
                    variant="ghost"
                    onPress={() => setStep('server')}
                    style={styles.flex}
                  />
                  <Button
                    title="Devam"
                    onPress={continueToCredentials}
                    style={styles.flex}
                  />
                </View>
              </>
            ) : null}

            {step === 'credentials' ? (
              <>
                <Text style={styles.title}>Giriş yap</Text>
                <Text style={styles.subtitle}>Odoo kullanıcı hesabınla devam et.</Text>

                <View style={styles.summary}>
                  <Pressable onPress={() => setStep('server')}>
                    <Text style={styles.summaryLabel}>Sunucu</Text>
                    <Text style={styles.summaryValue} numberOfLines={1}>
                      {serverUrl}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => setStep('database')}>
                    <Text style={styles.summaryLabel}>Veritabanı</Text>
                    <Text style={styles.summaryValue}>{database}</Text>
                  </Pressable>
                </View>

                <Field label="E-posta" required>
                  <Input
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="saha@example.com"
                  />
                </Field>

                <Field label="Şifre" required>
                  <Input
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="••••"
                  />
                </Field>

                {error ? <Text style={styles.error}>{error}</Text> : null}

                <Button
                  title="Giriş yap"
                  onPress={() => void submit()}
                  loading={loading}
                  style={styles.submit}
                />
                {DEMO_MODE ? (
                  <Button
                    title="Demo olarak gir"
                    variant="secondary"
                    disabled={loading}
                    onPress={() => void demoLogin()}
                  />
                ) : null}
                <Button
                  title="Sunucu / veritabanını değiştir"
                  variant="ghost"
                  onPress={() => setStep('server')}
                />
              </>
            ) : null}

            <Text style={styles.note}>
              Giriş gerçek Odoo oturumu ile açılır · iş/form verisi `field_operation_mobile`
              modülü hazır olunca gelecek.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    hero: {
      backgroundColor: colors.primary,
      paddingHorizontal: spacing.xl,
      paddingBottom: 40,
      alignItems: 'flex-start',
    },
    logo: {
      width: 52,
      height: 52,
      borderRadius: 16,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.lg,
    },
    logoText: {
      color: colors.white,
      fontSize: 26,
      fontWeight: '800',
    },
    brand: {
      marginTop: spacing.lg,
      color: colors.white,
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    brandSub: {
      marginTop: 4,
      color: 'rgba(255,255,255,0.78)',
      fontSize: 14,
    },
    formArea: {
      flex: 1,
    },
    scroll: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    card: {
      marginTop: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      padding: spacing.xl,
      gap: spacing.lg,
      ...shadow,
      shadowColor: colors.shadow,
    },
    progressRow: {
      flexDirection: 'row',
      gap: 6,
    },
    progressDot: {
      flex: 1,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
    },
    progressDotActive: {
      backgroundColor: colors.primary,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.primaryDark,
      marginTop: -spacing.sm,
    },
    title: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.muted,
      marginTop: -spacing.sm,
    },
    submit: {
      marginTop: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    flex: {
      flex: 1,
    },
    databaseList: {
      gap: spacing.sm,
    },
    databaseOption: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      backgroundColor: colors.surfaceAlt,
    },
    databaseOptionActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    databaseOptionText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    databaseOptionTextActive: {
      color: colors.primaryDark,
    },
    summary: {
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      gap: spacing.sm,
    },
    summaryLabel: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    summaryValue: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    helper: {
      fontSize: 12,
      color: colors.muted,
    },
    notice: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.text,
      backgroundColor: colors.surfaceAlt,
      borderLeftWidth: 3,
      borderLeftColor: colors.primary,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    error: {
      fontSize: 13,
      color: colors.dangerText,
      backgroundColor: colors.dangerSoft,
      padding: spacing.md,
      borderRadius: radius.md,
    },
    note: {
      fontSize: 11,
      lineHeight: 16,
      color: colors.muted,
      textAlign: 'center',
    },
  });

const lightStyles = createStyles(lightColors);
const darkStyles = createStyles(darkColors);
