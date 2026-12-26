#!/bin/bash
# bake.sh Blender <сценарий> '<json>' ... : запекание через очередь ноутбука
cd "$(dirname "$0")"; B=$HOME/Applications/Blender.app/Contents; shift
"$B/MacOS/Blender" -b --python-exit-code 1 -P bake.py -- "$@" 2>&1 | grep -vE "^$|^Fra:|Read |INFO:|^Info: Baking|Warning: Node|image texture node found|INFO |Blender quit" | tail -80 | cut -c1-400; date +%T
