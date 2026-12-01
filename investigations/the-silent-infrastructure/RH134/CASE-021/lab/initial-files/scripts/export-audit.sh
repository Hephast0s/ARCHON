#!/usr/bin/env bash
mkdir -p archive
for f in $(ls staging); do cp staging/$f archive/; done
