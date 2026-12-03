export const executionScript = String.raw`#!/bin/bash
set -eu
umask 077
language=$1
source_file=$2
time_ms=$3
memory_kb=$4
input_file=$PWD/judge-input.txt
scratch=$(mktemp -d)
work=$(sudo mktemp -d)
trap 'rm -rf -- "$scratch"; sudo rm -rf -- "$work"' EXIT
sudo chmod 755 "$work"
sudo install -d -o nobody -g nogroup -m 700 "$work/build"
sudo install -m 644 -- "$source_file" "$work/$source_file"
cd "$work/build"

case "$language" in
  c)
    compiler=(/usr/bin/gcc -std=c17 -O2 "$work/$source_file" -o program)
    program=(./program)
    ;;
  cpp)
    compiler=(/usr/bin/g++ -std=c++17 -O2 "$work/$source_file" -o program)
    program=(./program)
    ;;
  java)
    compiler=(/usr/bin/javac -J-XX:ActiveProcessorCount=1 -encoding UTF-8 -d . "$work/$source_file")
    program=(/usr/bin/java -XX:ActiveProcessorCount=1 -XX:+UseSerialGC "-Xmx$((memory_kb / 1024))m" -cp . Main)
    ;;
  python)
    compiler=(/usr/bin/python3 -I -c 'import sys; compile(open(sys.argv[1], "rb").read(), sys.argv[1], "exec")' "$work/$source_file")
    program=(/usr/bin/python3 -I "$work/$source_file")
    ;;
  *) exit 2 ;;
esac

run_limited() {
  local budget=$1 memory=$2 file_limit=$3
  shift 3
  sudo -u nobody -- /bin/bash -c '
    ulimit -f "$1"
    ulimit -u 48
    ulimit -c 0
    memory=$2
    shift 2
    if [ "$memory" -gt 0 ]; then ulimit -v "$memory"; fi
    exec "$@"
  ' judge "$file_limit" "$memory" /usr/bin/timeout --kill-after=0.3s "$budget" "$@"
}

run_limited 8s 0 8192 "${"${"}compiler[@]}" > "$scratch/compile" 2>&1 || {
  printf '6 0\n'
  head -c 65000 "$scratch/compile"
  exit 0
}

memory=$memory_kb
[ "$language" != java ] || memory=0
seconds=$(printf '%d.%03ds' "$((time_ms / 1000))" "$((time_ms % 1000))")
started=$(date +%s%N)
status=0
run_limited "$seconds" "$memory" 64 "${"${"}program[@]}" < "$input_file" > "$scratch/out" 2> "$scratch/err" || status=$?
elapsed=$(( ($(date +%s%N) - started) / 1000000 ))
if [ "$(wc -c < "$scratch/out")" -gt 65000 ] || [ "$(wc -c < "$scratch/err")" -gt 65000 ]; then
  printf '8 %d\n' "$elapsed"
elif [ "$status" -eq 124 ] || [ "$status" -eq 137 ]; then
  printf '5 %d\n' "$elapsed"
elif [ "$status" -eq 0 ]; then
  printf '3 %d\n' "$elapsed"
  cat "$scratch/out"
elif grep -qiE 'OutOfMemoryError|Cannot allocate memory|bad_alloc|MemoryError' "$scratch/err"; then
  printf '7 %d\nmemory limit\n' "$elapsed"
else
  printf '11 %d\n' "$elapsed"
  cat "$scratch/err"
fi
`;
