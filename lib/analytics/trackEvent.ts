import type { UserEventName } from '@/lib/services/eventTrackingService';

/**
 * Fire-and-forget funnel event logger posting to authenticated POST /api/events.
 * Swallows failures so offline or unauthenticated sessions are never disrupted.
 */
export function trackEvent(
  eventName: UserEventName,
  metadata?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventName, metadata: metadata ?? {} }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt learner flows
  }
}
