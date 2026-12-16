import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Download, X } from 'lucide-react';
import { APP_VERSION } from '../../version';

export function UpdateChecker() {
  const [updateAvailable, setUpdateAvailable] = useState<any>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkForUpdate = async () => {
      try {
        const res = await fetch('/version.json?t=' + Date.now());
        if (!res.ok) return;
        const data = await res.json();
        
        if (data.version && data.version !== APP_VERSION) {
          // Version comparison: only update if remote version is newer
          const compareVersions = (v1: string, v2: string) => {
            const p1 = v1.replace(/^v/, '').split('.').map(Number);
            const p2 = v2.replace(/^v/, '').split('.').map(Number);
            for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
              const num1 = p1[i] || 0;
              const num2 = p2[i] || 0;
              if (num1 > num2) return 1;
              if (num1 < num2) return -1;
            }
            return 0;
          };
          
          if (compareVersions(data.version, APP_VERSION) > 0) {
            if (mounted) {
              setUpdateAvailable(data);
              setIsOpen(true);
            }
          }
        }
      } catch (err) {
        // Silently ignore update check failures (offline, unbuilt, etc.)
      }
    };
    
    // Check initially
    checkForUpdate();

    // Check again when the app comes back to focus
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkForUpdate();
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const handleUpdate = async () => {
    // Force the PWA to actually swap to the new build instead of relying on a
    // plain reload (which often leaves the old service worker in control).
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            await new Promise<void>((resolve) => {
              const onClaim = () => resolve();
              navigator.serviceWorker.addEventListener('controllerchange', onClaim, { once: true });
              // Fallback if the controller never changes (first-time SW)
              setTimeout(resolve, 3000);
            });
          }
        }
      }
    } catch (err) {
      console.error('[UpdateChecker] forced update failed, falling back to reload', err);
    }
    window.location.reload();
  };

  if (!updateAvailable) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          {/* The panel is capped to the viewport and splits into three rows:
              header and footer stay put, only the release notes scroll. A long
              entry used to push the buttons off screen with no way to reach
              them, since nothing in here could scroll. */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-indigo-500/30 bg-slate-900 shadow-2xl sm:max-h-[calc(100dvh-3rem)]"
          >
            {/* Ambient Background Glow */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-32 rounded-full bg-indigo-500/10 blur-3xl" />
            
            <div className="relative z-10 flex shrink-0 items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-400">
                  <Download size={24} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl font-bold tracking-tight text-white">Update Available</h3>
                  <p className="text-xs font-bold text-slate-400">
                    {APP_VERSION} <span className="text-slate-600">→</span> <span className="text-indigo-400">{updateAvailable.version}</span>
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                className="-mr-1 shrink-0 p-2 text-slate-500 transition-colors hover:text-white"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-1 custom-scrollbar sm:px-6">
              {updateAvailable.latestRelease && (
                <div className="mb-4 rounded-2xl border border-slate-700/50 bg-slate-800/50 p-4">
                  <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-700/50 pb-2">
                    <h4 className="min-w-0 text-sm font-bold leading-snug text-white">{updateAvailable.latestRelease.title}</h4>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">{updateAvailable.date}</span>
                  </div>
                  <div className="space-y-2">
                    {updateAvailable.latestRelease.items?.slice(0, 3).map((item: any, idx: number) => (
                      <div key={idx} className="flex gap-2 text-xs">
                        <span className={`shrink-0 ${
                          item.category === 'Feature' ? 'text-emerald-400' :
                          item.category === 'UI' ? 'text-indigo-400' :
                          item.category === 'Math' ? 'text-amber-400' :
                          item.category === 'Bug Fix' ? 'text-rose-400' : 'text-slate-400'
                        }`}>
                          [{item.category}]
                        </span>
                        <span className="leading-snug text-slate-300">{item.description}</span>
                      </div>
                    ))}
                    {updateAvailable.latestRelease.items?.length > 3 && (
                      <p className="mt-2 text-[10px] italic text-slate-500">And more changes...</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="relative z-10 flex shrink-0 gap-3 px-5 pb-5 pt-2 sm:px-6 sm:pb-6">
              <button 
                onClick={() => setIsOpen(false)}
                className="flex-1 rounded-xl py-3 text-sm font-bold text-slate-400 transition-colors hover:text-white"
              >
                Later
              </button>
              <button 
                onClick={handleUpdate}
                className="flex-[2] rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition-all hover:bg-indigo-500"
              >
                Refresh to Update
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
