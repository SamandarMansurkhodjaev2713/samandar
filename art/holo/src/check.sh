#!/bin/sh
# Контрольные листы через общую очередь
cd "$(dirname "$0")" && "$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -P check_blender.py -- > ../probe/blender.log 2>&1; echo КОНЕЦ >> ../probe/blender.log
