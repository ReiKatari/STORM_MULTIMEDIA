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

rotate_log_if_needed() {
  if [ -f "$LOG_FILE" ]; then
    local sz
    sz="$(wc -c < "$LOG_FILE" 2>/dev/null || echo 0)"
    if [ "${sz:-0}" -gt "$MAX_LOG_BYTES" ]; then
      mv -f "$LOG_FILE" "${LOG_FILE}.1" 2>/dev/null || : > "$LOG_FILE"
    fi
  fi
}

stop_pid_file "$PID_FILE"
stop_pid_file "$WATCHDOG_PID_FILE"

rotate_log_if_needed

nohup bash -c '
APP_DIR="$1"
PID_FILE="$2"
LOG_FILE="$3"
MAX_LOG_BYTES="$4"
echo "$$" > "$PID_FILE"
trap "rm -f \"$PID_FILE\"; exit 0" EXIT INT TERM
while true; do
  if [ -f "$LOG_FILE" ]; then
    SZ="$(wc -c < "$LOG_FILE" 2>/dev/null || echo 0)"
    if [ "${SZ:-0}" -gt "$MAX_LOG_BYTES" ]; then
      mv -f "$LOG_FILE" "${LOG_FILE}.1" 2>/dev/null || : > "$LOG_FILE"
    fi
  fi
  echo "[$(date "+%Y-%m-%d %H:%M:%S")] Запуск сторожа STORM MULTIMEDIA на порту ${PORT:-3900}..." >> "$LOG_FILE"
  node "$APP_DIR/watchdog.js" >> "$LOG_FILE" 2>&1
  EXIT_CODE=$?
  echo "[$(date "+%Y-%m-%d %H:%M:%S")] Сторож STORM MULTIMEDIA завершился с кодом $EXIT_CODE. Авто-перезапуск через 3 сек..." >> "$LOG_FILE"
  sleep 3
done
' _ "$APP_DIR" "$PID_FILE" "$LOG_FILE" "$MAX_LOG_BYTES" >> "$LOG_FILE" 2>&1 &

echo "STORM MULTIMEDIA демон запущен в фоне (PID: $!, лог: $LOG_FILE)"
