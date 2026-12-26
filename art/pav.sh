#!/bin/bash
# pav.sh Blender <сценарий.py> '<json>' : запекание павильона. Тяжёлое: ./pav.sh Blender ...  Разбор с "dry":1 идёт мимо очереди.
cd "$(dirname "$0")"; B=$HOME/Applications/Blender.app/Contents; shift; f=$1; shift
"$B/MacOS/Blender" -b --python-exit-code 1 -P "$f" -- "$@" 2>&1 | grep -vE "^$|^Fra:|Read |INFO:|^Info: Baking|Warning: Node|image texture node found|INFO |Blender quit" | tail -90 | cut -c1-500; date +%T
