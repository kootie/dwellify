// Simple in-memory rate limiter for Next.js API routes
// Note: For production, use a distributed store like Redis
const rateLimitMap = new Map<string, { count: number; lastRequest: number }>();

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS = 10; // 10 requests per window

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.lastRequest > WINDOW_MS) {
    rateLimitMap.set(ip, { count: 1, lastRequest: now });
    return true;
  }
  if (entry.count < MAX_REQUESTS) {
    entry.count++;
    entry.lastRequest = now;
    rateLimitMap.set(ip, entry);
    return true;
  }
  return false;
} 