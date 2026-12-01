#!/bin/bash
for f in $(ls staging); do cp staging/$f archive/; done
