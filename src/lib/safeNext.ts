/**
 * The page to go to after signing in, from a `?next=` link. Only paths on
 * this site are followed, so a link can't send someone to another website.
 */
export function safeNext(next: string | null | undefined, fallback = '/') {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : fallback;
}
