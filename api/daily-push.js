// Runs daily from Vercel Cron (~10 AM IST). Sends an empty "wake up" push to every saved phone.
// The phone's service worker builds the message from its own khata, so no customer data is stored here.
const webpush = require('web-push');
const PROJECT = process.env.FIREBASE_PROJECT_ID || 'credittrail';
const API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyA2xjlHfcpRZv9Nshrb8sxMA_SvSGQ7p3E';
const SITE = process.env.SITE_URL || 'https://udhaarchase.vercel.app/';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/pushSubs`;
const H = { Referer: SITE };

module.exports = async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'unauthorized' });
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!pub || !priv) return res.status(500).json({ error: 'VAPID keys missing' });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:121sarfarosh@gmail.com', pub, priv);
  let sent = 0, gone = 0, failed = 0, token = '';
  do {
    const r = await fetch(`${BASE}?pageSize=300&key=${API_KEY}${token ? '&pageToken=' + token : ''}`, { headers: H });
    if (!r.ok) return res.status(502).json({ error: 'firestore list failed', status: r.status, sent });
    const data = await r.json();
    for (const doc of data.documents || []) {
      let sub; try { sub = JSON.parse(doc.fields.sub.stringValue); } catch (e) { continue; }
      try { await webpush.sendNotification(sub, '{}', { TTL: 6 * 3600, urgency: 'normal' }); sent++; }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { gone++; await fetch(`https://firestore.googleapis.com/v1/${doc.name}?key=${API_KEY}`, { method: 'DELETE', headers: H }).catch(() => {}); }
        else failed++;
      }
    }
    token = data.nextPageToken || '';
  } while (token);
  res.status(200).json({ sent, gone, failed });
};
