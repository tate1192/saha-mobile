#!/usr/bin/env bash
# Saha web (PWA) build + deploy: dist -> /var/www/mobil
# Kullanim: ./scripts/deploy_web.sh
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${TARGET:-/var/www/mobil}"
cd "$REPO"

echo '==> export:web (demo mod acik: giris ekraninda Demo olarak gir)'
export EXPO_PUBLIC_DEMO_MODE="${EXPO_PUBLIC_DEMO_MODE:-true}"
export EXPO_PUBLIC_ODOO_PROXY="${EXPO_PUBLIC_ODOO_PROXY:-true}"
npm run export:web >/dev/null

echo "==> PWA katmani (manifest + sw + ikonlar)"
cp web-overlay/manifest.json web-overlay/sw.js dist/
mkdir -p dist/icons
python3 - <<'PY'
from PIL import Image
src = Image.open('assets/images/icon.png').convert('RGB')
src.resize((192, 192), Image.LANCZOS).save('dist/icons/icon-192.png', optimize=True)
src.resize((512, 512), Image.LANCZOS).save('dist/icons/icon-512.png', optimize=True)
src.resize((180, 180), Image.LANCZOS).save('dist/icons/apple-touch-icon-180.png', optimize=True)
# maskable: %80 guvenli alan -> kenar bosluklu
bg = Image.new('RGB', (512, 512), (15, 118, 110))
inner = src.resize((410, 410), Image.LANCZOS)
bg.paste(inner, (51, 51))
bg.save('dist/icons/maskable-512.png', optimize=True)
PY

echo "==> index.html enjeksiyonu"
python3 - <<'PY'
import pathlib
p = pathlib.Path('dist/index.html')
html = p.read_text()
head = (
    '<link rel="manifest" href="/manifest.json"/>'
    # theme-color'i PR'daki patch-web-html.mjs light/dark media query'siyle ekliyor, burada ekleme
    '<meta name="mobile-web-app-capable" content="yes"/>'
    '<meta name="apple-mobile-web-app-capable" content="yes"/>'
    '<meta name="apple-mobile-web-app-status-bar-style" content="default"/>'
    '<meta name="apple-mobile-web-app-title" content="Saha"/>'
    '<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png"/>'
)
if 'rel="manifest"' not in html:
    html = html.replace('</head>', head + '</head>')
sw = (
    '<script>if("serviceWorker" in navigator){'
    'window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){});});}</script>'
)
if 'serviceWorker' not in html:
    html = html.replace('</body>', sw + '</body>')
p.write_text(html)
print('index.html: manifest + sw enjekte edildi')
PY

echo "==> $TARGET"
mkdir -p "$TARGET"
rsync -a --delete dist/ "$TARGET"/
chown -R www-data:www-data "$TARGET"
find "$TARGET" -type d -exec chmod 755 {} +
find "$TARGET" -type f -exec chmod 644 {} +

echo "==> nginx reload"
nginx -t >/dev/null && systemctl reload nginx

echo "==> dogrulama"
curl -s -o /dev/null -w "  /            %{http_code}\n" https://mobil.truncservis.com/
curl -s -o /dev/null -w "  /manifest.json %{http_code} %{content_type}\n" https://mobil.truncservis.com/manifest.json
curl -s -o /dev/null -w "  /sw.js       %{http_code} %{content_type}\n" https://mobil.truncservis.com/sw.js
curl -s -o /dev/null -w "  /icons/icon-512.png %{http_code} %{size_download}b\n" https://mobil.truncservis.com/icons/icon-512.png
echo "bitti: https://mobil.truncservis.com"
