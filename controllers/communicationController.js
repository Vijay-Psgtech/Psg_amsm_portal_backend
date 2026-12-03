import mongoose from 'mongoose';
import MentorMessage from '../models/MentorMessage.js';
import MentorRequest from '../models/MentorRequest.js';
import Notification from '../models/Notification.js';
import { createNotification } from '../services/notifications.js';

async function findAcceptedRequest(requestId, userId, role) {
  const participantField = role === 'mentor' ? 'mentor' : 'mentee';
  return MentorRequest.findOne({
    _id: requestId,
    status: 'accepted',
    [participantField]: userId,
  });
}

export async function getConversation(req, res, next) {
  try {
    const { requestId } = req.params;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentorship.' });
    }
    const request = await findAcceptedRequest(requestId, req.auth.userId, req.auth.role);
    if (!request) return res.status(404).json({ message: 'Accepted mentorship not found.' });

    await MentorMessage.updateMany(
      { request: requestId, recipient: req.auth.userId, readAt: null },
      { $set: { readAt: new Date() } }
    );
    await Notification.updateMany(
      { request: requestId, user: req.auth.userId, type: 'message', readAt: null },
      { $set: { readAt: new Date() } }
    );
    const messages = await MentorMessage.find({ request: requestId })
      .populate('sender', 'name profile.name')
      .sort({ createdAt: 1 })
      .lean();
    return res.json({
      messages: messages.map((message) => ({
        id: message._id.toString(),
        senderId: message.sender?._id?.toString() || '',
        senderName: message.sender?.profile?.name || message.sender?.name || 'Former participant',
        body: message.body,
        createdAt: message.createdAt,
        readAt: message.readAt,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const { requestId } = req.params;
    const { body } = req.body;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentorship.' });
    }
    if (typeof body !== 'string' || !body.trim() || body.trim().length > 2000) {
      return res.status(400).json({ message: 'Message must contain 1–2,000 characters.' });
    }
    const request = await findAcceptedRequest(requestId, req.auth.userId, req.auth.role);
    if (!request) return res.status(404).json({ message: 'Accepted mentorship not found.' });

    const recipient = req.auth.role === 'mentor' ? request.mentee : request.mentor;
    const message = await MentorMessage.create({
      request: request._id,
      sender: req.auth.userId,
      recipient,
      body: body.trim(),
    });
    await createNotification({
      user: recipient,
      request: request._id,
      type: 'message',
      title: 'New mentorship message',
      body: 'You have a new private message.',
    });

    return res.status(201).json({
      message: {
        id: message.id,
        senderId: req.auth.userId,
        body: message.body,
        createdAt: message.createdAt,
      },
      delivery: 'in-app',
    });
  } catch (error) {
    return next(error);
  }
}

async function createDueSessionReminders(userId, role) {
  const now = new Date();
  const until = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const participantField = role === 'mentor' ? 'mentor' : 'mentee';
  const requests = await MentorRequest.find({
    [participantField]: userId,
    status: 'accepted',
    sessions: { $elemMatch: { scheduledAt: { $gte: now, $lte: until }, heldAt: null, cancelledAt: null } },
  }).select('sessions').lean();

  for (const request of requests) {
    for (const session of request.sessions || []) {
      if (!session.scheduledAt || session.heldAt || session.cancelledAt || session.scheduledAt < now || session.scheduledAt > until) continue;
      const dedupeKey = `session-reminder:${userId}:${request._id}:${session.number}`;
      await Notification.updateOne(
        { dedupeKey },
        {
          $setOnInsert: {
            user: userId,
            request: request._id,
            type: 'session',
            title: 'Mentorship session coming up',
            body: `Session ${session.number} is scheduled within the next 24 hours.`,
            dedupeKey,
          },
        },
        { upsert: true }
      );
    }
  }
}

export async function getNotifications(req, res, next) {
  try {
    await createDueSessionReminders(req.auth.userId, req.auth.role);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ user: req.auth.userId }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ user: req.auth.userId, readAt: null }),
    ]);
    return res.json({
      notifications: notifications.map((notification) => ({
        id: notification._id.toString(),
        type: notification.type,
        title: notification.title,
        body: notification.body,
        requestId: notification.request?.toString() || null,
        createdAt: notification.createdAt,
        readAt: notification.readAt,
      })),
      unreadCount,
      emailDelivery: 'not-configured',
    });
  } catch (error) {
    return next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.notificationId)) {
      return res.status(400).json({ message: 'Choose a valid notification.' });
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, user: req.auth.userId, readAt: null },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!notification) return res.status(404).json({ message: 'Unread notification not found.' });
    return res.json({ notificationId: notification.id, readAt: notification.readAt });
  } catch (error) {
    return next(error);
  }
}
