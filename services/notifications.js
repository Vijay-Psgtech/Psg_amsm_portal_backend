import Notification from '../models/Notification.js';

export async function createNotification({ user, request = null, type, title, body, dedupeKey }) {
  const notification = new Notification({ user, request, type, title, body, dedupeKey });
  await notification.save();
  return notification;
}
