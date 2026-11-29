import { Shipment } from '../models/Shipment.js';
import { DriverWithdrawal } from '../models/DriverWithdrawal.js';
import { z } from 'zod';
import { audit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';

/**
 * Get driver earnings summary and history
 */
export async function getDriverEarnings(req, res) {
    const driverId = req.user._id;

    // 1. Get all shipments assigned to this driver that are DELIVERED or CLOSED
    const shipments = await Shipment.find({
        assignedDriverId: driverId,
        status: { $in: ['DELIVERED', 'CLOSED'] }
    }).sort({ createdAt: -1 });

    // 2. Calculate totals
    // In a real system, earnings would be calculated when status changes to DELIVERED
    // Here we do it on the fly for the MVP
    const DRIVER_PERCENTAGE = 0.7; // Driver gets 70%

    const totalEarnings = shipments.reduce((sum, s) => {
        const earnings = (s.price || 0) * DRIVER_PERCENTAGE;
        return sum + earnings;
    }, 0);

    // 3. Get pending withdrawals
    const pendingWithdrawals = await DriverWithdrawal.find({
        driverId,
        status: { $in: ['PENDING', 'PROCESSING'] }
    });

    const processingAmount = pendingWithdrawals.reduce((sum, w) => sum + w.amount, 0);

    // 4. Get completed withdrawals
    const withdrawalHistory = await DriverWithdrawal.find({
        driverId
    }).sort({ createdAt: -1 });

    const successfullyWithdrawn = withdrawalHistory
        .filter(w => w.status === 'SUCCESS')
        .reduce((sum, w) => sum + w.amount, 0);

    const availableBalance = Math.max(0, totalEarnings - successfullyWithdrawn - processingAmount);

    res.json({
        summary: {
            totalLifetimeEarnings: Math.round(totalEarnings),
            successfullyWithdrawn: Math.round(successfullyWithdrawn),
            processingAmount: Math.round(processingAmount),
            availableBalance: Math.round(availableBalance)
        },
        shipments: shipments.map(s => ({
            _id: s._id,
            referenceId: s.referenceId,
            status: s.status,
            totalPrice: s.price,
            driverShare: Math.round((s.price || 0) * DRIVER_PERCENTAGE),
            deliveredAt: s.unloadedAt || s.updatedAt
        })),
        withdrawals: withdrawalHistory
    });
}

/**
 * Handle withdrawal request
 */
export async function requestWithdrawal(req, res) {
    const { amount, upiId } = z.object({ amount: z.number().finite().min(100).multipleOf(0.01), upiId: z.string().trim().regex(/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/) }).parse(req.body);
    if (req.user.driverApprovalStatus !== 'APPROVED') return res.status(403).json({ error: 'Driver approval required' });
    const driverId = req.user._id;

    // 1. Validate balance (re-calculate on fly)
    const shipments = await Shipment.find({
        assignedDriverId: driverId,
        status: { $in: ['DELIVERED', 'CLOSED'] }
    });
    const DRIVER_PERCENTAGE = 0.7;
    const totalEarnings = shipments.reduce((sum, s) => sum + ((s.price || 0) * DRIVER_PERCENTAGE), 0);

    const existingWithdrawals = await DriverWithdrawal.find({
        driverId,
        status: { $in: ['PENDING', 'PROCESSING', 'SUCCESS'] }
    });
    const totalWithdrawnOrLocked = existingWithdrawals.reduce((sum, w) => sum + w.amount, 0);

    const available = totalEarnings - totalWithdrawnOrLocked;

    if (amount > available) {
        return res.status(400).json({ error: 'Insufficient balance' });
    }

    // 2. Create withdrawal record
    const withdrawal = await DriverWithdrawal.create({
        driverId,
        amount,
        upiId,
        status: 'PENDING'
    });

    // Settlement is reviewed manually until a confirmed payout integration is configured.
    await audit({
        actorId: driverId,
        action: 'WITHDRAWAL_REQUESTED',
        entityType: 'Withdrawal',
        entityId: withdrawal._id,
        metadata: { amount, upiId }
    });

    res.json({ message: 'Withdrawal request received and is pending settlement review.', withdrawal });
}
