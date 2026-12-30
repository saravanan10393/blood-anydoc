#!/bin/sh
# Publish the committed project and its static demo without force pushing.
set -eu
repo=saravanan10393/blood-anydoc
url="https://github.com/$repo.git"
github_git() {
    git -c credential.https://github.com.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' "$@"
}
test "$(gh api "repos/$repo" --jq .visibility)" = public
tree=$(git rev-parse --verify main:docs)
git cat-file -e main:docs/index.html
github_git fetch "$url" refs/heads/gh-pages
parent=$(git rev-parse FETCH_HEAD)
github_git push "$url" main:refs/heads/main
if [ "$tree" != "$(git rev-parse "$parent^{tree}")" ]; then
    commit=$(git commit-tree "$tree" -p "$parent" -m "Publish studio from $(git rev-parse --short main)")
    github_git push "$url" "$commit:refs/heads/gh-pages"
fi
