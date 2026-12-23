/** The game is set in Singapore, wherever it is played. */
export const TZ = 'Asia/Singapore';

/** A time in Singapore, as an email client would show it: '2:30 pm'. */
export function sgTime(d = new Date()): string {
  return d.toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
}
