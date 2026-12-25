// The iPhone app's web view has no print dialog and ignores file downloads, so
// those buttons did nothing there. The iOS share sheet covers both: it offers
// Print, Save to Files and Mail for the shared file. Browsers and the Android
// app keep their existing print and download behavior.

export type ShareResult = 'shared' | 'cancelled' | 'needs-tap' | 'failed';

export async function shareFile(file: File): Promise<ShareResult> {
  if (typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [file] })) return 'failed';
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError') return 'cancelled';
    // Sharing must follow a tap. A slow download can outlive the first one.
    return name === 'NotAllowedError' ? 'needs-tap' : 'failed';
  }
}

function pageStyles(): string {
  return Array.from(document.styleSheets).map(sheet => {
    try {
      return Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
    } catch {
      return ''; // Cross-origin stylesheet (web fonts): not readable, not needed.
    }
  }).join('\n');
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Shares a static copy of the given element. Scripts and controls are removed.
export async function sharePrintable(element: HTMLElement, title: string): Promise<ShareResult> {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('script, button, input, textarea, select, .no-print').forEach(node => node.remove());
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>${pageStyles()}</style></head><body>${copy.outerHTML}</body></html>`;
  const fileName = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cheffo-doggo'}.html`;
  return shareFile(new File([html], fileName, { type: 'text/html' }));
}

export async function printOrShare(title: string): Promise<void> {
  const root = document.querySelector<HTMLElement>('main') ?? document.getElementById('root');
  if (!root) return;
  const result = await sharePrintable(root, title);
  if (result === 'failed' || result === 'needs-tap') window.alert('Could not open the share sheet. Please try again.');
}
