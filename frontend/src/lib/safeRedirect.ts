/**
 * Only follow redirects that stay inside this app. A value like "//evil.com" or "https://evil.com"
 * would otherwise turn the post-login redirect into an open redirect.
 */
export function safeRedirect(target: unknown, fallback = '/'): string {
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : fallback;
}
