#!/usr/bin/env bash
# Última etapa do GitHub: envia os arquivos, grava a versão na master e publica a página.
# Uso: publish-version.sh <versão> <pasta com os pacotes>
set -euo pipefail
versao="$1" pacotes="$2" tag="v$1" notas="$(mktemp)"

if git ls-remote --exit-code origin "refs/tags/$tag" >/dev/null; then
  # Nova tentativa depois de uma falha no fim: a versão já está gravada.
  echo "A tag $tag já existe."
else
  node scripts/next-version.mjs --write "$notas"
  test "$(node -p "require('./package.json').version")" = "$versao"
  # Rascunho até o último arquivo chegar: nenhum app encontra uma versão pela metade.
  gh release view "$tag" >/dev/null 2>&1 || gh release create "$tag" --draft --title "TURZX Studio $versao" --notes-file "$notas"
  gh release upload "$tag" "$pacotes"/* --clobber

  git add package.json package-lock.json CHANGELOG.md
  git commit -m "chore(release): $versao"
  git tag "$tag"
  # A tag marca exatamente o código empacotado. Se a master andou nesse meio-tempo, ela recebe a versão por merge,
  # e os commits novos entram na próxima.
  git fetch origin master
  git switch --detach origin/master
  git merge --no-edit -m "chore(release): $versao na master" "$tag"
  git push --atomic origin HEAD:refs/heads/master "refs/tags/$tag"
fi
gh release edit "$tag" --draft=false --latest
