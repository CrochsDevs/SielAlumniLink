import { client } from '../../config/db.js';
import { randomUUID } from 'node:crypto';

const db = client.db('SielAlumni');
const eventsCollection = db.collection('events');

const toObjectId = async (id) => {
  const { ObjectId } = await import('mongodb');
  return id instanceof ObjectId ? id : new ObjectId(id);
};

export const EventModel = {
  async findAll({ activeOnly = false } = {}) {
    const filter = activeOnly ? { isActive: true } : { calendarDeleted: { $ne: true } };
    return await eventsCollection.find(filter).sort({ createdAt: -1, _id: -1 }).toArray();
  },

  async findById(id) {
    try {
      return await eventsCollection.findOne({ _id: await toObjectId(id), calendarDeleted: { $ne: true } });
    } catch {
      return null;
    }
  },

  async create(data) {
    const now = new Date();
    const doc = {
      title: data.title,
      description: data.description || '',
      descriptionFormat: data.descriptionFormat === 'html' ? 'html' : 'text',
      location: data.location || '',
      activityType: data.activityType || 'event',
      deliveryMode: data.deliveryMode || 'onsite',
      organizer: data.organizer || 'SielAlumni',
      registrationLimited: data.registrationLimited === true,
      registrationOpensAt: data.registrationOpensAt ? new Date(data.registrationOpensAt) : null,
      registrationClosesAt: data.registrationClosesAt ? new Date(data.registrationClosesAt) : null,
      startAt: data.startAt ? new Date(data.startAt) : now,
      endAt: data.endAt ? new Date(data.endAt) : null,
      isActive: data.isActive !== false,
      createdBy: data.createdBy ? String(data.createdBy) : null,
      createdAt: now,
      updatedAt: now,
      ...(data.isActive !== false && { calendarRevision: randomUUID(), calendarSyncAt: now }),
    };
    const result = await eventsCollection.insertOne(doc);
    return { ...doc, _id: result.insertedId };
  },

  async updateById(id, data) {
    try {
      const objectId = await toObjectId(id);
      const update = {};
      ['title', 'description', 'descriptionFormat', 'location', 'isActive', 'activityType', 'deliveryMode', 'organizer', 'registrationLimited'].forEach((key) => {
        if (data[key] !== undefined) update[key] = data[key];
      });
      if (data.startAt !== undefined) update.startAt = data.startAt ? new Date(data.startAt) : null;
      if (data.endAt !== undefined) update.endAt = data.endAt ? new Date(data.endAt) : null;
      for (const key of ['registrationOpensAt', 'registrationClosesAt']) {
        if (data[key] !== undefined) update[key] = data[key] ? new Date(data[key]) : null;
      }
      const result = await eventsCollection.updateOne(
        { _id: objectId, calendarDeleted: { $ne: true } },
        { $set: { ...update, updatedAt: new Date(), calendarRevision: randomUUID(), calendarSyncAt: new Date() } }
      );
      if (!result.matchedCount) return null;
      return await eventsCollection.findOne({ _id: objectId });
    } catch {
      return null;
    }
  },

  async deleteById(id) {
    try {
      const objectId = await toObjectId(id);
      const removed = await eventsCollection.deleteOne({ _id: objectId, calendarDeleted: { $ne: true }, calendarLock: { $exists: false }, calendarEventId: { $exists: false } });
      if (removed.deletedCount) return true;
      const result = await eventsCollection.updateOne(
        { _id: objectId, calendarDeleted: { $ne: true } },
        { $set: { isActive: false, calendarDeleted: true, calendarRevision: randomUUID(), calendarSyncAt: new Date() } }
      );
      return result.matchedCount > 0;
    } catch {
      return false;
    }
  },
};

export default EventModel;
