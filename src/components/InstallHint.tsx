import { useEffect, useState } from 'react';
import { X, Share, Download } from 'lucide-react';
import { useInstallPrompt } from './ui';

const KEY = 'edeafyx.install.dismissed';

function standalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** A one time, dismissible note that explains how to install EdeafyX on this device. */
export default function InstallHint() {
  const { canInstall, install } = useInstallPrompt();
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed || standalone()) return;
    const iosDevice = isIOS();
    setIos(iosDevice);
    const t = window.setTimeout(() => setShow(iosDevice || canInstall), 4000);
    return () => window.clearTimeout(t);
  }, [canInstall]);

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable */
    }
  };

  if (!show) return null;
  return (
    <div className="install-hint" role="dialog" aria-label="Install EdeafyX">
      <img src="./icons/icon-192.png" alt="" width={44} height={44} />
      <div className="flex-1 min-w-0">
        <p className="font-bold" style={{ margin: 0 }}>Install EdeafyX</p>
        {ios ? (
          <p style={{ margin: '2px 0 0', fontSize: '0.9rem' }}>
            Tap <Share size={15} aria-label="Share" style={{ display: 'inline', verticalAlign: '-2px' }} /> Share in Safari, then Add to Home Screen. It opens full screen and works offline.
          </p>
        ) : (
          <p style={{ margin: '2px 0 0', fontSize: '0.9rem' }}>Add it to your home screen or desktop. It opens in its own window and works offline.</p>
        )}
      </div>
      {!ios && canInstall && (
        <button className="btn btn-teal btn-sm" onClick={async () => { await install(); close(); }}>
          <Download size={16} aria-hidden="true" /> Install
        </button>
      )}
      <button className="icon-btn" onClick={close} aria-label="Close install note">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
