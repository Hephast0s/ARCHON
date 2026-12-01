#!/usr/bin/env bash
grep "Accepted publickey" logs/auth.sample.log > logs/failures.txt
