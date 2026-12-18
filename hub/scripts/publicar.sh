#!/usr/bin/env bash
# Publica o Hub em ../portal. Guarda os arquivos de código (_next/static) da versão anterior,
# para quem está com o Hub aberto continuar navegando até atualizar (sem a tela "This page couldn't load").
set -euo pipefail
rm -rf .next out
export NEXT_PUBLIC_VERSAO=$(date +%s)
next build
echo "{\"v\":\"$NEXT_PUBLIC_VERSAO\"}" > out/versao.json
# Lista dos arquivos desta versão (a próxima publicação guarda só estes, não acumula para sempre).
(cd out/_next/static && find . -type f ! -name ".atual" | sort > .atual)
ANTERIOR=$(mktemp -d)
if [ -f ../portal/_next/static/.atual ]; then
  (cd ../portal/_next/static && while read -r f; do if [ -f "$f" ]; then mkdir -p "$ANTERIOR/$(dirname "$f")"; cp "$f" "$ANTERIOR/$f"; fi; done < .atual)
elif [ -d ../portal/_next/static ]; then
  cp -r ../portal/_next/static/. "$ANTERIOR"/   # primeira vez com a lista: guarda a versão que está no ar
fi
rm -rf ../portal
cp -r out ../portal
# Devolve os arquivos da versão anterior que não existem na nova (não sobrescreve nada da nova).
cp -rn "$ANTERIOR"/. ../portal/_next/static/ 2>/dev/null || true
rm -rf "$ANTERIOR"
touch ../.nojekyll
