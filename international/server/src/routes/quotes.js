import express from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { InternationalQuote } from '../models/InternationalQuote.js';
import { InternationalUser } from '../models/InternationalUser.js';
const router = express.Router();
const quoteSchema = z.object({ origin: z.string().trim().min(1), destination: z.string().trim().min(1), weight: z.number().positive(), commodity: z.string().trim().min(1).default('General Cargo'), type: z.enum(['AIR', 'OCEAN', 'ROAD', 'RAIL']), businessType: z.enum(['B2B', 'B2C', 'C2C']).default('B2B') });
router.use(async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    const claims = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret');
    const user = await InternationalUser.findById(claims.id).select('_id role').lean();
    if (!user) return res.status(401).json({ error: 'Sign in required' });
    req.user = user;
    next();
  } catch { res.status(401).json({ error: 'Sign in required' }); }
});
router.post('/', async (req, res) => {
  try { const data = quoteSchema.parse(req.body); res.status(201).json(await InternationalQuote.create({ ...data, customerId: req.user._id })); }
  catch (error) { res.status(400).json({ error: error.message }); }
});
router.get('/', async (req, res) => {
  try { res.json(await InternationalQuote.find(req.user.role === 'MANAGER' ? {} : { customerId: req.user._id }).sort({ createdAt: -1 }).limit(100)); }
  catch { res.status(500).json({ error: 'Could not retrieve quotes' }); }
});
router.patch('/:id', async (req, res) => {
  if (req.user.role !== 'MANAGER') return res.status(403).json({ error: 'Manager access required' });
  try {
    const data = z.object({ status: z.enum(['PENDING', 'QUOTED', 'APPROVED', 'REJECTED']).optional(), estimatedPrice: z.number().nonnegative().optional() }).parse(req.body);
    const quote = await InternationalQuote.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!quote) return res.status(404).json({ error: 'Quote not found' });
    res.json(quote);
  } catch (error) { res.status(400).json({ error: error.message }); }
});
export default router;
