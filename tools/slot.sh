#!/bin/bash
# usage: tools/slot.sh <command...>   Runs a heavy command (Electron, Blender) when one of LL_SLOTS slots is free,
# so many people or agents can share one computer. A slot whose owner has died is reclaimed.
N=${LL_SLOTS:-5}; D=${TMPDIR:-/tmp}/ll-slots; mkdir -p "$D"
while :; do
  for i in $(seq 1 "$N"); do
    S="$D/$i"
    if mkdir "$S" 2>/dev/null; then
      echo $$ > "$S/pid"; trap 'rm -f "$S/pid"; rmdir "$S" 2>/dev/null' EXIT INT TERM
      "$@"; exit $?
    fi
    P=$(cat "$S/pid" 2>/dev/null)
    if [ -n "$P" ] && ! kill -0 "$P" 2>/dev/null; then rm -f "$S/pid"; rmdir "$S" 2>/dev/null; fi
  done
  sleep 1
done
