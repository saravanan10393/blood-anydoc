#!/bin/sh
# Run from the local Git repository using a GitHub CLI account with repository
# creation, push and Pages administration permissions. Never force push.
set -eu
repo=saravanan10393/blood-anydoc
test "$(gh api user --jq .login)" = saravanan10393 || { echo 'Expected the saravanan10393 account.' >&2; exit 1; }
git rev-parse --verify main >/dev/null
if ! gh api "repos/$repo" --silent; then
    gh repo create "$repo" --public --description 'Local document-to-Markdown conversion in Blood and zero-import WebAssembly. Experimental AnyDoc port.'
fi
test "$(gh api "repos/$repo" --jq .visibility)" = public || { echo 'Expected a public repository.' >&2; exit 1; }
git -c credential.https://github.com.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' push "https://github.com/$repo.git" main:main
if ! gh api "repos/$repo/pages" --silent; then
    gh api -X POST "repos/$repo/pages" -f 'source[branch]=main' -f 'source[path]=/docs'
fi
gh api "repos/$repo/pages" --jq '{url:.html_url,source:.source,status:.status}'
