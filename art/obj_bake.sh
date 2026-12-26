#!/bin/bash
# obj_bake.sh Blender <сценарий> '<json>': печь предметов. Запускать через lock.sh; проба с "dry":1 идёт мимо очереди. Журнал: out/<сценарий>.log
cd "$(dirname "$0")"; B=$HOME/Applications/Blender.app/Contents; shift; S=$1; shift; L=out/${LOG:-${S%.py}}.log
"$B/MacOS/Blender" -b --python-exit-code 1 -P $S -- "$@" 2>&1 | grep --line-buffered -vE "^$|^Fra:|Read |INFO:|^Info: Baking|Warning: Node|image texture node found|INFO |Blender quit|Memory" > $L; tail -60 $L | cut -c1-900; date +%T
