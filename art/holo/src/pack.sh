#!/bin/sh
# Сжатие для сайта: meshopt, без потери высот (-vtf) и частоты клипов (-af 24)
cd "$(dirname "$0")/.." && mkdir -p min && for n in holo props bust; do [ -f $n.glb ] && ../../node_modules/.bin/gltfpack -i $n.glb -o min/$n.glb -cc -kn -km -kv -ke -af 24 -ar 14 -vtf -vn 10; done; ls -l min
