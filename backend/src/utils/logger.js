export const logger = {
  info: (msg, meta) => console.log(`[MICRO360 INFO] ${new Date().toISOString()} - ${msg}`, meta ?? ''),
  warn: (msg, meta) => console.warn(`[MICRO360 WARN] ${new Date().toISOString()} - ${msg}`, meta ?? ''),
  error: (msg, meta) => console.error(`[MICRO360 ERROR] ${new Date().toISOString()} - ${msg}`, meta ?? ''),
};
