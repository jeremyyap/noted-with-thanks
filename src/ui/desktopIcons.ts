/**
 * Icons on the desktop wallpaper, for the look of a work computer. Only the website
 * shortcut does anything: it opens its page in a new tab.
 * Each is drawn as a small SVG: a folder, a file with its type, a drive, the bin.
 */
type Kind = 'folder' | 'docx' | 'xlsx' | 'pdf' | 'pptx' | 'drive' | 'bin' | 'link' | 'web';

const ICONS: { kind: Kind; label: string; url?: string }[] = [
  { kind: 'bin', label: 'Recycle bin' },
  { kind: 'web', label: 'jeremyy.dev', url: 'https://jeremyy.dev/' },
  { kind: 'drive', label: 'Shared Drive (S:)' },
  { kind: 'link', label: 'Staff Self-Service' },
  { kind: 'folder', label: 'New folder (3)' },
  { kind: 'folder', label: 'DO NOT DELETE' },
  { kind: 'docx', label: 'PR-01 (2019).docx' },
  { kind: 'xlsx', label: 'Timesheet_FINAL_v2.xlsx' },
  { kind: 'pptx', label: 'Townhall Q3.pptx' },
  { kind: 'pdf', label: 'Org chart (old).pdf' },
];

/** File colours, matching the attachment badges in the mail client. */
const FILE_COLOR: Partial<Record<Kind, string>> = { docx: '#2f6fbd', xlsx: '#2e8b57', pdf: '#c0392b', pptx: '#c0582f' };

function svg(kind: Kind): string {
  const file = FILE_COLOR[kind];
  if (file)
    return (
      '<path d="M10 4h20l10 10v30H10z" fill="#fff" stroke="#c9d2dc"/><path d="M30 4v10h10" fill="#e8edf2" stroke="#c9d2dc"/>' +
      '<path d="M16 22h18M16 27h18M16 32h12" stroke="#c9d2dc" stroke-width="2"/>' +
      `<rect x="4" y="30" width="26" height="13" rx="2" fill="${file}"/>` +
      `<text x="17" y="39.5" font-size="8" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial, sans-serif">${kind.toUpperCase()}</text>`
    );
  switch (kind) {
    case 'folder':
      return '<path d="M4 12h15l4 5h21v25H4z" fill="#e0a82e"/><path d="M4 19h40v23H4z" fill="#f4c542"/>';
    case 'drive':
      return (
        '<rect x="5" y="14" width="38" height="20" rx="3" fill="#dfe5ec" stroke="#9aa7b5"/>' +
        '<circle cx="36" cy="24" r="2.5" fill="#4caf50"/><path d="M10 24h16" stroke="#9aa7b5" stroke-width="2"/>' +
        '<path d="M14 34l-3 7h26l-3-7" fill="#9aa7b5"/><circle cx="24" cy="41" r="2" fill="#2f6fbd"/>'
      );
    case 'web':
      // A website shortcut: a globe, with the shortcut arrow badge.
      return (
        '<circle cx="24" cy="22" r="16" fill="#4fa3e0" stroke="#1d5f99" stroke-width="2"/>' +
        '<ellipse cx="24" cy="22" rx="7" ry="16" fill="none" stroke="#e8f3fc" stroke-width="1.6"/>' +
        '<path d="M8 22h32M11 13h26M11 31h26" stroke="#e8f3fc" stroke-width="1.6"/>' +
        '<rect x="4" y="30" width="14" height="14" rx="2" fill="#fff" stroke="#9aa7b5"/><path d="M8 40l6-6M10 34h4v4" stroke="#2f6fbd" stroke-width="1.8" fill="none"/>'
      );
    case 'bin':
      return (
        '<path d="M12 12h24l-3 31H15z" fill="#dfe5ec" stroke="#9aa7b5"/><path d="M9 11h30" stroke="#9aa7b5" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M19 17l1 21M24 17v21M29 17l-1 21" stroke="#9aa7b5" stroke-width="1.5"/>' +
        '<path d="M16 6h16v3H16z" fill="#fff" transform="rotate(-8 24 8)"/>'
      );
    default:
      // A shortcut: the request form's yellow square, with the arrow badge.
      return (
        '<rect x="8" y="6" width="32" height="32" rx="6" fill="#ffd447" stroke="#b8892a" stroke-width="2"/>' +
        '<path d="M16 16h16M16 22h16M16 28h10" stroke="#b8892a" stroke-width="2.5" stroke-linecap="round"/>' +
        '<rect x="4" y="30" width="14" height="14" rx="2" fill="#fff" stroke="#9aa7b5"/><path d="M8 40l6-6M10 34h4v4" stroke="#2f6fbd" stroke-width="1.8" fill="none"/>'
      );
  }
}

/** Puts the icons into `root` (an empty element on the desktop). */
export function drawDesktopIcons(root: HTMLElement): void {
  for (const { kind, label, url } of ICONS) {
    const item = document.createElement(url ? 'a' : 'div');
    item.className = 'desk-icon';
    if (item instanceof HTMLAnchorElement && url) {
      item.href = url;
      item.target = '_blank';
      item.rel = 'noopener noreferrer';
      item.classList.add('desk-icon--link');
    } else {
      item.setAttribute('aria-hidden', 'true');
    }
    // Our own static SVG; the label goes in as text.
    item.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${svg(kind)}</svg>`;
    const name = document.createElement('span');
    name.textContent = label;
    item.append(name);
    root.append(item);
  }
}
