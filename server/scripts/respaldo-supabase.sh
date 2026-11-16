#!/usr/bin/env bash
# Usa PGSERVICE / PGSERVICEFILE y ~/.pgpass o PGPASSFILE, no claves en argumentos.
set -euo pipefail
umask 077
if [[ $# != 3 || "$3" != /* || ! -d "$3" ]]; then
  echo 'Uso: bash scripts/respaldo-supabase.sh cancha|aqui_es|rancho DESTINATARIO_AGE RUTA_ABSOLUTA_EXISTENTE' >&2
  exit 2
fi
local_pos="$1"
case "$local_pos" in cancha|aqui_es|rancho) ;; *) exit 2 ;; esac
: "${PGSERVICE:?Configura un perfil distinto por restaurante}"
if [[ ! "$PGSERVICE" =~ ^[a-zA-Z0-9_-]+$ ]]; then
  echo 'El perfil PostgreSQL contiene caracteres no admitidos.' >&2
  exit 2
fi
conexion="service=$PGSERVICE sslmode=verify-full connect_timeout=10"
command -v pg_dump >/dev/null
command -v psql >/dev/null
command -v age >/dev/null
codigo=$(psql --dbname="$conexion" --no-password -XAtq -v ON_ERROR_STOP=1 -c 'SELECT codigo FROM public.identidad_restaurante WHERE id=1')
if [[ "$codigo" != "$local_pos" ]]; then
  echo 'La base no corresponde al restaurante indicado. No se generó el respaldo.' >&2
  exit 1
fi
destino=${3%/}
tmp=$(mktemp "$destino/.duvly.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
archivo="$destino/duvly-$local_pos-$(date -u +%Y%m%dT%H%M%SZ)-${tmp##*.}.dump.age"
pg_dump --dbname="$conexion" --no-password --format=custom --schema=public --no-owner --no-privileges |
  age --recipient "$2" --output "$tmp"
mv -- "$tmp" "$archivo"
printf 'Respaldo cifrado: %s\n' "$archivo"
