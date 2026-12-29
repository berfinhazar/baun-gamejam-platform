#!/usr/bin/env bash
# Veritabanını yedekler ve yedeği geçici bir veritabanına geri yükleyip satır sayılarını karşılaştırır.
# DATABASE_URL=... BACKUP_DIR=/yedek scripts/backup.sh
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL gerekli}"
directory="${BACKUP_DIR:-./yedek}"
umask 077
mkdir -p "$directory"
file="$directory/gamejam-$(date -u +%Y%m%dT%H%M%SZ).dump"
probe="gamejam_geri_yukleme_$$"

counts() {
  psql "$1" -XAtq -c "select format('select %L, count(*) from public.%I;', tablename, tablename) from pg_tables where schemaname = 'public' order by tablename" | psql "$1" -XAtq
}

pg_dump "$DATABASE_URL" --format=custom --no-owner --file="$file"

target="$(node -e 'const u = new URL(process.argv[1]); u.pathname = "/" + process.argv[2]; console.log(u.href)' "$DATABASE_URL" "$probe")"
psql "$DATABASE_URL" -Xq -c "create database $probe"
trap 'psql "$DATABASE_URL" -Xq -c "drop database if exists $probe"' EXIT
pg_restore --no-owner --exit-on-error --dbname="$target" "$file"

# Yedek alınırken yazılan satırlar fark üretebilir. Fark varsa yedek saklanır, komut hata koduyla biter.
if ! diff <(counts "$DATABASE_URL") <(counts "$target"); then
  echo "Satır sayıları farklı. Yedek alınırken yazma olmuş olabilir: $file" >&2
  exit 1
fi
echo "Yedek alındı ve geri yüklenerek doğrulandı: $file ($(du -h "$file" | cut -f1), $(counts "$target" | wc -l) tablo)"
