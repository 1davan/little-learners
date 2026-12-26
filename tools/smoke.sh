#!/bin/bash
# usage: tools/smoke.sh <outdir> <level> [game ...]  (no games = all 26). Plays each for ~20 s, five at a time, unseen,
# and prints only the games that logged an error, a jump or a graphics failure.
O=$1; L=$2; shift 2; mkdir -p "$O"
G="$*"; [ -z "$G" ] && G="colours counting shapes feelings sizes paint patterns where more body sink moo share band pots story words dress myday snack cook candy bricks blocks balance roll puzzles letters dig music hatch tracks volcano snowman melt shop weather night"
one() { r=$(tools/qa-shots.sh "$1" "$L" "$O" 5 4000 2>&1 | grep -E "UNCAUGHT|REJECT|AUTOERR|TELEPORT" | cut -c1-110 | head -3 | tr '\n' ';')
  n=$(ls "$O/$1-L$L"/shot*.png 2>/dev/null | wc -l | tr -d ' '); g=$(grep -ciE "useProgram|shader error|program not valid" "$O/$1-L$L/log.txt" 2>/dev/null)
  echo "$1 shots=$n gl=${g:-?} ${r:-clean}"; }
for g in $G; do while [ "$(jobs -rp | wc -l)" -ge 5 ]; do sleep 0.3; done; one "$g" & done > "$O/summary-L$L.txt"; wait
grep -v "shots=5 gl=0 clean" "$O/summary-L$L.txt"; echo "clean: $(grep -c 'shots=5 gl=0 clean' "$O/summary-L$L.txt") of $(wc -l < "$O/summary-L$L.txt" | tr -d ' ')"
