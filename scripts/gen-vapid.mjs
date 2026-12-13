// Génère une paire de clés VAPID pour les notifications. À copier dans les variables d'environnement Vercel.
import { generateVAPIDKeys } from 'web-push';
const k = generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}`);
