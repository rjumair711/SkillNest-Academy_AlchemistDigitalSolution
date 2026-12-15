/**
 * Minimal server-side HTML sanitizer for announcement bodies written in the rich-text editor.
 * Allows a small set of formatting tags; strips every attribute except a safe href on links.
 */
const ALLOWED = new Set(['p', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'a', 'br', 'div', 'span', 'h3']);

export function sanitizeHtml(html = '') {
  return String(html)
    .replace(/<(script|style|iframe|object|embed|template)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name, attrs) => {
      const n = name.toLowerCase();
      if (!ALLOWED.has(n)) return '';
      if (tag.startsWith('</')) return `</${n}>`;
      if (n === 'a') {
        const href = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
        const url = href ? (href[2] ?? href[3] ?? '') : '';
        return /^https?:\/\//i.test(url) ? `<a href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">` : '<a>';
      }
      return `<${n}>`;
    });
}
