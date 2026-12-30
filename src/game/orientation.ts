/**
 * Automatic Landscape Orientation & Fullscreen Helper (Mobile / Capacitor / PWA)
 * Best-effort runtime lock that works cleanly without throwing in restricted browsers or iframes.
 */
export async function lockLandscapeFullscreen(allowFullscreen = true): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // 1. Best-effort fullscreen request only during a user gesture (avoids console warning on mount)
  if (allowFullscreen) {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const isFullscreen = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement,
      );
      if (!isFullscreen) {
        if (typeof docEl.requestFullscreen === 'function') {
          await docEl.requestFullscreen({ navigationUI: 'hide' }).catch(() =>
            docEl.requestFullscreen?.().catch(() => {}),
          );
        } else if (typeof docEl.webkitRequestFullscreen === 'function') {
          await Promise.resolve(docEl.webkitRequestFullscreen()).catch(() => {});
        }
      }
    } catch {
      // Ignore blocked fullscreen in iframes or unsupported browsers
    }
  }

  // 2. Best-effort landscape orientation lock (works on Android Chrome, PWA, and WebView)
  try {
    const orient = screen?.orientation as { lock?: (o: string) => Promise<void> } | undefined;
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape').catch(() => {});
    }
  } catch {
    // Ignore orientation lock restrictions gracefully
  }
}

export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}
