#!/bin/bash
# ========================================================
# STORM MULTIMEDIA - Скрипт автозапуска и сторож для Synology NAS
# ========================================================

export PATH="$PATH:/usr/local/bin:/usr/bin:/bin:/var/packages/Node.js_v22/target/usr/local/bin:/var/packages/Node.js_v20/target/usr/local/bin:/var/packages/Node.js_v18/target/usr/local/bin"
export PORT="${PORT:-3900}"
export NODE_ENV=production

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR" || exit 1

PID_FILE="$APP_DIR/daemon.pid"
WATCHDOG_PID_FILE="$APP_DIR/watchdog.pid"
LOG_FILE="$APP_DIR/daemon.log"
MAX_LOG_BYTES=5242880

stop_pid_file() {
  local pf="$1"
  if [ -f "$pf" ]; then
    local old_pid
    old_pid="$(tr -d '[:space:]' < "$pf" 2>/dev/null)"
    if [ -n "$old_pid" ] && kill -0 "$old_pid" 2>/dev/null; then
      kill -TERM "$old_pid" 2>/dev/null || true
      sleep 1
      if kill -0 "$old_pid" 2>/dev/null; then
        kill -KILL "$old_pid" 2>/dev/null || true
      fi
    fi
    rm -f "$pf"
  fi
}

rotate_log_copytruncate() {
  local lf="$1"
  local max_bytes="$2"
  if [ -f "$lf" ]; then
    local sz
    sz="$(wc -c < "$lf" 2>/dev/null | tr -d '[:space:]')"
    if [ "${sz:-0}" -gt "$max_bytes" ]; then
      cp -f "$lf" "${lf}.1" 2>/dev/null || true
      : > "$lf"
    fi
  fi
}

warn_if_port_bound() {
  local check_port="$1"
  local bound=0
  local detail=""
  if command -v ss >/dev/null 2>&1; then
    detail="$(ss -ltnp 2>/dev/null | grep -E ":${check_port}[[:space:]]" | head -n 3)"
    [ -n "$detail" ] && bound=1
  elif command -v netstat >/dev/null 2>&1; then
    detail="$(netstat -ltnp 2>/dev/null | grep -E ":${check_port}[[:space:]]" | head -n 3)"
    [ -n "$detail" ] && bound=1
  elif command -v lsof >/dev/null 2>&1; then
    detail="$(lsof -iTCP:"${check_port}" -sTCP:LISTEN -n -P 2>/dev/null | head -n 3)"
    [ -n "$detail" ] && bound=1
  elif command -v node >/dev/null 2>&1; then
    if ! node -e "const net=require('net');const s=net.createServer();s.once('error',()=>process.exit(1));s.once('listening',()=>s.close(()=>process.exit(0)));s.listen(Number(process.argv[1]));" "$check_port" 2>/dev/null; then
      bound=1
      detail="TCP port ${check_port} is already bound by another process"
    fi
  fi
  if [ "$bound" -eq 1 ]; then
    local msg="[$(date '+%Y-%m-%d %H:%M:%S')] WARNING: Порт ${check_port} уже занят другим процессом! Возможен конфликт запуска STORM MULTIMEDIA."
    echo "$msg" >&2
    echo "$msg" >> "$LOG_FILE"
    if [ -n "$detail" ]; then
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] WARNING: Детали порта ${check_port}: $detail" >&2
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] WARNING: Детали порта ${check_port}: $detail" >> "$LOG_FILE"
    fi
  fi
}

stop_pid_file "$PID_FILE"
stop_pid_file "$WATCHDOG_PID_FILE"

rotate_log_copytruncate "$LOG_FILE" "$MAX_LOG_BYTES"
warn_if_port_bound "$PORT"

nohup bash -c '
APP_DIR="$1"
PID_FILE="$2"
LOG_FILE="$3"
MAX_LOG_BYTES="$4"
CHECK_PORT="${PORT:-3900}"
echo "$$" > "$PID_FILE"

rotate_live_log() {
  if [ -f "$LOG_FILE" ]; then
    local sz
    sz="$(wc -c < "$LOG_FILE" 2>/dev/null | tr -d "[:space:]")"
    if [ "${sz:-0}" -gt "$MAX_LOG_BYTES" ]; then
      cp -f "$LOG_FILE" "${LOG_FILE}.1" 2>/dev/null || true
      : > "$LOG_FILE"
    fi
  fi
}

# Live background log size checker (copytruncate every 60s when > 5 MB)
(
  while true; do
    sleep 60
    rotate_live_log
  done
) &
LOG_ROTATOR_PID=$!

cleanup_daemon() {
  kill "$LOG_ROTATOR_PID" 2>/dev/null || true
  rm -f "$PID_FILE"
  exit 0
}
trap cleanup_daemon EXIT INT TERM

while true; do
  rotate_live_log
  if command -v ss >/dev/null 2>&1; then
    PORT_INFO="$(ss -ltnp 2>/dev/null | grep -E ":${CHECK_PORT}[[:space:]]" | head -n 2)"
    if [ -n "$PORT_INFO" ]; then
      echo "[$(date "+%Y-%m-%d %H:%M:%S")] WARNING: Порт ${CHECK_PORT} уже занят перед запуском watchdog: $PORT_INFO" >> "$LOG_FILE"
    fi
  elif command -v netstat >/dev/null 2>&1; then
    PORT_INFO="$(netstat -ltnp 2>/dev/null | grep -E ":${CHECK_PORT}[[:space:]]" | head -n 2)"
    if [ -n "$PORT_INFO" ]; then
      echo "[$(date "+%Y-%m-%d %H:%M:%S")] WARNING: Порт ${CHECK_PORT} уже занят перед запуском watchdog: $PORT_INFO" >> "$LOG_FILE"
    fi
  fi
  echo "[$(date "+%Y-%m-%d %H:%M:%S")] Запуск сторожа STORM MULTIMEDIA на порту ${CHECK_PORT}..." >> "$LOG_FILE"
  node "$APP_DIR/watchdog.js" >> "$LOG_FILE" 2>&1
  EXIT_CODE=$?
  rotate_live_log
  echo "[$(date "+%Y-%m-%d %H:%M:%S")] Сторож STORM MULTIMEDIA завершился с кодом $EXIT_CODE. Авто-перезапуск через 3 сек..." >> "$LOG_FILE"
  sleep 3
done
' _ "$APP_DIR" "$PID_FILE" "$LOG_FILE" "$MAX_LOG_BYTES" >/dev/null 2>&1 &

echo "STORM MULTIMEDIA демон запущен в фоне (PID: $!, лог: $LOG_FILE)"
