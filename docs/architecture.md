# Mimari

> Durum: hedef mimari taslağı; Expo iskeleti mevcut, gerçek API henüz yok.

## 1. İlkeler

1. **Tek mobil uygulama:** Android + iOS aynı kod tabanı.
2. **Backend tek doğruluk kaynağı:** iş kuralları, yetkiler ve veri Odoo'da kalır.
3. **İnce mobil API:** app Odoo iç alan adlarına değil, sürümlü bir sözleşmeye bağlanır.
4. **Tenant-aware:** uygulama birden fazla Odoo veritabanına bağlanabilir; token tenant'a bağlıdır.
5. **Offline-first:** saha bağlantısı kopabilir; form/imza/foto kaybolmaz.
6. **Geriye uyumluluk:** app eski API sürümleriyle de çalışabilir.

## 2. Katmanlar

```
[Mobil app — Expo/React Native]
        │ HTTPS / JSON (/api/mobile/v1)
        ▼
[Odoo 19 + mobil API modülü]
   ├─ iş (field.operation)
   ├─ form (field.operation.forms)
   ├─ sektör modülleri (pest / disinfect / grease duct)
   └─ PostgreSQL + filestore
```

| Katman | Sorumluluk |
|---|---|
| Mobil app | Ekran, offline önbellek, kamera/imza/GPS, push, tenant seçimi |
| Odoo mobil API | Mobil sözleşme, token, capability, sync, medya |
| Odoo | İş kuralları, yetkiler, form/imza, stok, rapor |
| PostgreSQL | Tenant verisi |

## 3. Mobil uygulama yapısı

```
app/                       # expo-router ekranları
  (tabs)/                  # İşlerim, Formlarım, Profil
  job/[id].tsx             # İş detayı
  form/[id].tsx            # Form detayı
src/
  api/                     # tipler, mock API, query key'leri
  auth/                    # SecureStore + Zustand
  components/              # ortak UI
  forms/                   # şema tabanlı FormRenderer
  theme/                   # renkler, boşluklar
  utils/                   # tarih, etiket, onay
```

### Tenant onboarding

1. Kullanıcı uygulamayı açar.
2. **Sunucu adresi** girilir (`https://...`; şema yazılmazsa `https://` eklenir).
3. **Veritabanı** seçilir/listelenir; liste kapalıysa elle girilir.
4. **Kullanıcı adı + şifre** ile giriş yapılır.
5. Login → token; `bootstrap` ile yetenekler ve marka bilgisi gelir.
6. Local SQLite tenant başına ayrı dosyada açılır.

Adım 3 ve 4 gerçek Odoo'ya gider: `src/api/odoo.ts` sırasıyla
`POST /web/database/list` ve `POST /web/session/authenticate` çağırır
(`list_db = True` gerekir). İş/form verisi hâlâ mock API'den gelir; gerçek veri
`field_operation_mobile` modülüyle açılacak.

Web build'i Odoo'ya doğrudan gidemez (Odoo CORS başlığı göndermiyor). Bu yüzden
`mobil.truncservis.com` üzerinde `/odoo/` yolu `https://truncservis.com/`
adresine proxy'lenir ve build `EXPO_PUBLIC_ODOO_PROXY=true` ile alınır; uygulama
aynı origin'deki `/odoo` tabanını kullanır. Native build doğrudan girilen URL'ye
gider.

Alternatif: QR/tenant kodu ile URL ve DB otomatik çözülebilir.

### Çok tenant davranışı

- Token tenant veritabanına bağlı.
- Local DB tenant başına ayrı; çıkışta temizlenir.
- Push token tenant bazında kaydedilir; bildirimde tenant ID taşınır.
- Kullanıcı birden fazla tenant'a üyeyse hesap değiştirebilir; veriler karışmaz.

## 4. Kimlik doğrulama

- Login → opak cihaz token'ı.
- DB'de yalnız SHA-256 hash'i; `expires_at`, `revoked`, `device_name`, `platform`, `last_used_at`.
- Şifre değişimi / pasif kullanıcı → token iptali.
- İstekler: `Authorization: Bearer <token>`.
- Token native'de yalnızca `SecureStore`'da; loglarda yok.
- Web önizlemede `localStorage` kullanılır (XSS'e açık). Bu yalnızca dahili önizleme içindir;
  üretim web hedefinde httpOnly cookie veya native uygulama tercih edilmelidir.

## 5. Capability modeli

`GET /bootstrap` yanıtı:

```json
{
  "tenant": {"code": "demo", "name": "Demo", "branding": {}},
  "user": {"id": 12, "name": "Ali", "groups": []},
  "capabilities": [
    "jobs.view",
    "jobs.execute",
    "forms.view",
    "forms.fill",
    "forms.sign",
    "gps.track"
  ],
  "api_version": "v1",
  "min_app_version": "1.2.0"
}
```

App Odoo grup adlarını bilmez; yalnızca bu listeye göre sekme/aksiyon gösterir.
Sunucu her istekte yetkiyi yeniden doğrular.

## 6. Form motoru

- Sunucu, form tipine göre bir **şema** döndürür.
- App sabit bir widget setiyle çizer:
  `text`, `textarea`, `number`, `boolean`, `select`, `multiselect`, `date`, `lines`, `signature`.
- Yeni sektör alanları çoğu zaman app güncellemesi gerektirmeden eklenebilir.
- Sunucu, alanların zorunlu/readonly/görünür olmasını ve son doğrulamayı yönetir.

## 7. Offline stratejisi

- İşler, form şemaları, sözlükler ve kullanıcı profili önbelleklenir.
- Native'de `expo-sqlite`, web'de `localStorage` anahtar-değer deposu kullanılır.
- Anahtarlar tenant + kullanıcı kapsamlıdır (`saha.<tenant>.<user>.*`); logout ve süresi geçmiş oturum bu kapsamı temizler.
- Form/imza/foto/konum outbox'a yazılır; bağlantı gelince gönderilir.
- İmza: `SignaturePad` çizimi normalize eder; `src/utils/signature-image.ts` strokları RGBA'ya rasterize edip `upng-js` ile PNG üretir. Sonuç `data:image/png;base64,...` olarak saklanır; gerçek API'ye gönderirken `data:` öneki ayrılır.
- Fotoğraf: `expo-image-picker` (native kamera, web dosya seçici) + `expo-image-manipulator`; genişlik 1280→720 arası kademeli küçültme, JPEG base64 hedefi ~510 KB altı. Byte'lar `saha.<tenant>.<user>.blob.<photoId>` anahtarında; outbox ve form detayı yalnızca `photoId`/metadata taşır, liste cache'lerinde foto alanı yoktur. Kapalı formun blob'ları serbest bırakılır; açılışta referanssız blob süpürgesi çalışır. Toplam blob bütçesi web'de 4M, native'de 200M karakterdir (logout/Temizle de siler).
- Konum: `expo-location` foreground izni; `GeoPoint` (`lat`, `lng`, `accuracy`, `captured_at`, `source`) iş kaydına yazılır. Taze fix için 30 dk güvenlik tavanı ve **Vazgeç** var; yalnızca 30 dk'dan yeni son bilinen konum yedek olarak kullanılır ve `source: last_known` ile işaretlenir.
- TanStack Query `networkMode: 'always'`; çevrimdışı mutation'lar pause edilmez, offline API'ye düşer.
- `SyncProvider` kuyruğun tamamını işler. Ağ hataları exponential backoff (`nextAttemptAt`) ile bekletilir; 4xx/iş kuralı hataları ayrı “başarısız” listesine alınır ve kuyruğu kilitlemez. Sunucu yazımı başarılıysa cache yazımı best-effort'tur; kota hatası operasyonu `failed` yapmaz.
- `OfflineBanner`: bekleyen/başarısız sayısı, `Senkronize et`, `Tekrar dene`, `Temizle`.
- Her mutasyonda `client_uuid` / `Idempotency-Key` (gerçek API için).
- `expected_write_date` ile çakışma; `409` + sunucu kaydı.
- `updated_since` ile delta çekme.
- Fotoğraflar cihazda sıkıştırılır (~300–500 KB hedef); outbox ve önbellek aynı veriyi tuttuğu için localStorage kotası izlenmelidir.
- Önbellek/kuyruk düz metindir; imza PNG, fotoğraf JPEG ve GPS koordinatları da bu kapsamdadır. Logout temizliği, cihaz disk şifrelemesi ve KVKK aydınlatması ile birlikte değerlendirilmelidir.

## 8. Medya, GPS, push

- **Medya:** kamera, sıkıştırma, yükleme kuyruğu; `ir.attachment` + metadata.
- **GPS:** vardiya başlat/durdur; arka plan konum; 5 dakikalık ping.
- **Push:** Expo Notifications; cihaz token'ı tenant bazında saklanır.

## 9. Güvenlik

- TLS zorunlu; HSTS.
- Token yalnız SecureStore'da; loglarda yok.
- DB'de token hash'i; `hmac.compare_digest`.
- Login rate limit; Odoo `_check_credentials` gecikmesi.
- Cihaz listesi + iptal.
- `list_db=False`, `dbfilter`, master password (Odoo tarafı).
- DB portu dışarı kapalı; tenant DB user'ı en az yetki.
- KVKK: konum/fotoğraf için aydınlatma, saklama, silme.

## 10. Tema (açık/koyu)

- `src/theme/index.ts` iki palet: `lightColors` / `darkColors`.
- `src/theme/ThemeProvider.tsx` → `AppThemeProvider` + `useTheme()`.
- Mod: `system | light | dark`; seçim `SecureStore` (web’de `localStorage`) ile kalıcı.
- `app.json` → `userInterfaceStyle: "automatic"`; Android için `expo-system-ui`; splash koyu varyant.
- Bileşenler statik renk yerine `useTheme()` + `lightStyles/darkStyles` kullanır.
- Profil ekranında **Sistem / Açık / Koyu** seçimi.
- Web `single` export sonrası `scripts/patch-web-html.mjs` ilk boyama/overscroll arka planını yamalar.

## 11. Dağıtım

- **Android:** EAS Build → AAB → Google Play (iç/closed testing).
- **iOS:** EAS Build → IPA → App Store Connect/TestFlight; uzun vadede unlisted/public App Store.
- **Güncelleme:** EAS Update (JS) + mağaza sürümü (native).
- **Sürüm uyumluluğu:** `min_app_version` ile zorunlu güncelleme; API `v1` sabit.

## 12. Sıradaki adımlar

1. Gerçek API istemcisi (`login`, `jobs`, `forms`, `sign`).
2. SQLite + outbox + çakışma yönetimi.
3. Gerçek imza canvas'ı, kamera, GPS.
4. Push + EAS Build.
