// src/lib/server/logger.ts
type Level = "info" | "warn" | "error";

interface LogEntry {
  ts: string;
  level: Level;
  msg: string;
  meta?: Record<string, unknown>;
}

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...(meta ? { meta } : {}),
  };
  // Di production: kirim ke stdout (Vercel/CloudWatch capture)
  // Di development: pretty print
  if (process.env.NODE_ENV === "production") {
    console.log(JSON.stringify(entry));
  } else {
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console.log(`[${level.toUpperCase()}] ${msg}${metaStr}`);
  }
}

export const logger = {
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};