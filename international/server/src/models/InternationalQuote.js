import mongoose from 'mongoose';

const internationalQuoteSchema = new mongoose.Schema({
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'InternationalUser', required: true, index: true },
    businessType: { type: String, enum: ['B2B', 'B2C', 'C2C'], default: 'B2B' },
    origin: { type: String, required: true },
    destination: { type: String, required: true },
    weight: { type: Number, required: true, min: 0.001 },
    commodity: { type: String, default: 'General Cargo' },
    type: { type: String, enum: ['AIR', 'OCEAN', 'ROAD', 'RAIL'], default: 'AIR' },
    status: { type: String, enum: ['PENDING', 'QUOTED', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    estimatedPrice: { type: Number },
}, { timestamps: true });

export const InternationalQuote = mongoose.model('InternationalQuote', internationalQuoteSchema);
