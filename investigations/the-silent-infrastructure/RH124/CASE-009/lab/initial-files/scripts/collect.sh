#!/usr/bin/env bash
mkdir -p logs
bash bin/check_sensors.sh 2>&1 >/dev/null
