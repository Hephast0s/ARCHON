#!/usr/bin/env bash
# BUG: incomplete resize
lvextend -L +50G /dev/vg_ledger/lv_pgdata
