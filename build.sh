#!/bin/sh
set -eu
mkdir -p dist
blood build anydoc --target wasm32-unknown-unknown --emit cdylib --release --opt 3 --lto full -o dist/anydoc.wasm
