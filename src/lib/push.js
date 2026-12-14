import { VAPID_PUBLIC_KEY } from '../../shared/config.js';
import { api } from './api.js';

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const pushState = () => {
  if (!pushSupported) return isIOS && !isStandalone ? 'needs-install' : 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
};

const keyBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export const registerSW = async () => {
  if (!('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.register('/sw.js'); } catch { return null; }
};

export const enablePush = async () => {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  const reg = (await navigator.serviceWorker.getRegistration()) || (await registerSW());
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
  await api.savePush(sub);
  return 'granted';
};

// Bestehendes Abo nach Login erneut speichern (falls Gerät/Account wechselt)
export const refreshPush = async () => {
  if (pushState() !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await api.savePush(sub).catch(() => {});
};

// Kleiner Gong, wenn die App offen ist
export const chime = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.65);
    });
  } catch { /* egal */ }
};
