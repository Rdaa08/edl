// Secrets générés automatiquement au premier usage et gardés en base : rien à configurer à la main.
import { generateVAPIDKeys } from 'web-push';
import { getMeta, setMetaIfAbsent } from './store';

export async function getVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const stored = await getMeta('vapid');
  if (stored) return JSON.parse(stored);
  return JSON.parse(await setMetaIfAbsent('vapid', JSON.stringify(generateVAPIDKeys())));
}

export async function getCronSecret(): Promise<string> {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const stored = await getMeta('cron-secret');
  if (stored) return stored;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const s = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  return setMetaIfAbsent('cron-secret', s);
}
