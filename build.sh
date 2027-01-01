#!/bin/sh
set -eu
mkdir -p docs
blood build anydoc --target wasm32-unknown-unknown --emit cdylib --release --opt s --lto full -o docs/anydoc.wasm
node bundle.mjs
