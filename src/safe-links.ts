/** GitHub data can contain user-controlled values; never interpolate raw attributes. */
export function githubHref(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password) return '#';
    return url.href.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  } catch {
    return '#';
  }
}

export const labelColor = (value: string) => /^[0-9a-f]{6}$/i.test(value) ? value : '888888';
