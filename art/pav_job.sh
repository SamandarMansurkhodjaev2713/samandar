#!/bin/bash
# pav_job.sh Blender <файл заданий>: несколько запеканий за одно место в очереди, строки вида: сценарий.py {json}. Держать до 15 минут.
cd "$(dirname "$0")"; while read -r f j <&3; do [ -n "$f" ] && ./pav.sh Blender "$f" "$j" | grep -E "остров|запечено|тень|ГОТОВО|rror|сетка"; done 3< "$2"; date +%T
