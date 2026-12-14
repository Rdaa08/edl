import { sendNotification, setVapidDetails } from 'web-push';
import { getVapidKeys } from './secrets';
import { listSubs, removeSub } from './store';

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** Envoie aux appareils des comptes donnés (tous les comptes si `userIds` est absent). Renvoie le nombre d'envois réussis. */
export async function pushTo(userIds: string[] | undefined, payload: PushPayload): Promise<number> {
  const { publicKey, privateKey } = await getVapidKeys();
  setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:edl@example.com', publicKey, privateKey);
  const subs = await listSubs(userIds);
  let ok = 0;
  await Promise.all(subs.map(async (sub) => {
    try {
      await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await removeSub(sub.endpoint);
      else console.error('push', code, (e as Error).message);
    }
  }));
  return ok;
}
