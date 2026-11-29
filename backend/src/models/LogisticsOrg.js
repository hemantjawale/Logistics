import mongoose from 'mongoose'
export const LogisticsOrg = mongoose.model('LogisticsOrg', new mongoose.Schema({ name: { type: String, required: true, trim: true } }, { timestamps: true }))
