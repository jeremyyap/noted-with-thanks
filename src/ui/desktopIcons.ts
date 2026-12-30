import { el } from './dom';

/**
 * Icons on the desktop wallpaper, for the look of a work computer. The ones with a
 * `url` open it in a new tab (one of them isn't what it says); the rest do nothing.
 * Each is drawn as a small SVG: a folder, a file with its type, a drive, the bin.
 */
type Kind = 'folder' | 'docx' | 'xlsx' | 'pdf' | 'pptx' | 'drive' | 'bin' | 'link' | 'web' | 'github' | 'video';

const ICONS: { kind: Kind; label: string; url?: string }[] = [
  { kind: 'bin', label: 'Recycle bin' },
  { kind: 'web', label: 'jeremyy.dev', url: 'https://jeremyy.dev/' },
  { kind: 'github', label: 'GitHub', url: 'https://github.com/jeremyyap/noted-with-thanks' },
  // Rick Astley, "Never Gonna Give You Up". \u200b lets the label wrap after an underscore.
  { kind: 'video', label: 'nsfw_DO_\u200bNOT_OPEN', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  // Looks like one more file, but opens the tip page. Near the top, because short screens hide the last icons.
  { kind: 'pdf', label: 'Kopi_Claim_\u200bFINAL.pdf', url: 'https://ko-fi.com/jeremyydev' },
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
    case 'github':
      // GitHub's mark on a white disc, with the shortcut arrow badge.
      return (
        '<circle cx="24" cy="22" r="17" fill="#fff"/>' +
        '<path transform="translate(8 6) scale(2)" fill="#1f2328" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>' +
        '<rect x="4" y="30" width="14" height="14" rx="2" fill="#fff" stroke="#9aa7b5"/><path d="M8 40l6-6M10 34h4v4" stroke="#2f6fbd" stroke-width="1.8" fill="none"/>'
      );
    case 'video':
      // A shortcut to an online video: a player with a play button, with the arrow badge.
      return (
        '<rect x="5" y="8" width="38" height="28" rx="4" fill="#26384d" stroke="#dfe5ec" stroke-width="2"/>' +
        '<path d="M20 14.5v12l10-6z" fill="#fff"/><path d="M21 31.5h17" stroke="#7f8ea0" stroke-width="2"/><path d="M21 31.5h6" stroke="#e05545" stroke-width="2"/>' +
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
    const item = el(url ? 'a' : 'div', 'desk-icon');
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
    item.append(el('span', '', label));
    root.append(item);
  }
}
