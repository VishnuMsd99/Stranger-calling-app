import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';

export const legalRouter = Router();

// Public web deletion endpoint required by Google Play Store Data Safety Policy
legalRouter.post('/delete-request', async (req, res) => {
  try {
    const body = z
      .object({
        phoneOrHandle: z.string().min(4).max(40),
        reason: z.string().max(400).optional(),
      })
      .parse(req.body);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute(
      `INSERT INTO deletion_requests (id, phone_or_handle, reason, status, created_at)
       VALUES ($1, $2, $3, 'RECEIVED', $4)`,
      [id, body.phoneOrHandle.trim(), body.reason ?? '', now]
    );

    res.json({
      requestId: id,
      status: 'RECEIVED',
      message: 'Your account and personal data deletion request will be processed within 72 hours.',
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid deletion request' });
  }
});
