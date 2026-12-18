import React from 'react';

type PreloadedComponent<P> = React.FC<P> & { preload: () => void };

/**
 * Like React.lazy, but renders nothing until the module is already loaded and
 * warms the module via preload() ahead of time. React's Suspense boundary
 * throttles revealing lazy content after a fallback has been shown, which made
 * prefetched pages still take ~300ms to appear on navigation.
 */
export function createPreloadedComponent<P = any>(
  loader: () => Promise<{ default: React.ComponentType<P> }>
): PreloadedComponent<P> {
  let Loaded: React.ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const attempt = (allowRetry: boolean): Promise<void> =>
    loader()
      .then((m) => {
        Loaded = m.default;
        listeners.forEach((fn) => fn());
        listeners.clear();
      })
      .catch((err) => {
        if (!allowRetry) throw err;
        return new Promise<void>((resolve) => setTimeout(resolve, 300)).then(() =>
          attempt(false)
        );
      });

  const load = (): Promise<void> => {
    if (!pending) {
      pending = attempt(true).catch((err) => {
        pending = null;
        throw err;
      });
    }
    return pending;
  };

  const Preloaded: PreloadedComponent<P> = (props: P) => {
    const [, forceRender] = React.useReducer((n: number) => n + 1, 0);

    React.useEffect(() => {
      if (Loaded) return;
      const notify = () => forceRender();
      listeners.add(notify);
      void load().catch(() => {});
      return () => {
        listeners.delete(notify);
      };
    }, []);

    if (!Loaded) return null;
    return React.createElement(Loaded, props);
  };

  Preloaded.preload = () => {
    void load().catch(() => {});
  };

  return Preloaded;
}
