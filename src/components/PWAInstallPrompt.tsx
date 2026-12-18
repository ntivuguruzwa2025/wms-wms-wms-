import React, { useEffect, useState } from 'react';

export default function PWAInstallPrompt() {
  const [deferred, setDeferred] = useState<any>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!visible || !deferred) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-[60] bg-white shadow-2xl border border-slate-200 rounded-2xl p-4 max-w-xs">
      <p className="text-sm font-bold text-slate-800">Install WMS</p>
      <p className="text-xs text-slate-500 mt-1">Add the app to your home screen for quick access.</p>
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => {
            deferred.prompt();
            setVisible(false);
          }}
          className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 rounded-xl"
        >
          Install
        </button>
        <button
          onClick={() => setVisible(false)}
          className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold py-2 rounded-xl"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
