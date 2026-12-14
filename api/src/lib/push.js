"use strict";
// Web push sender, shared by alerts and campmaster scheduling. null when the VAPID keys aren't set (see docs/SETUP.md).
const webpush = require("web-push");
const vapid = { subject: process.env.VAPID_SUBJECT, pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY };
const pushReady = !!(vapid.subject && vapid.pub && vapid.priv);
if (pushReady) webpush.setVapidDetails(vapid.subject, vapid.pub, vapid.priv);
const send = pushReady ? (sub, payload, options) => webpush.sendNotification(sub, payload, options) : null;
module.exports = { send, pushReady, vapid };
