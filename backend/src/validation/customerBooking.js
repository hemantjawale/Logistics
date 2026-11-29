import { z } from 'zod'

const point = z.object({
  name: z.string().trim().min(1),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
})

export const customerBookingSchema = z.object({
  origin: point,
  destination: point,
  packageDetails: z.object({ weight: z.number().finite().positive(), dimensions: z.string().trim().min(1) }),
  goodsImages: z.array(z.string()).max(6).default([]),
  deliveryType: z.enum(['standard', 'express']).default('standard'),
  transportMode: z.enum(['ROAD', 'RAIL', 'SEA']).default('ROAD'),
  businessType: z.enum(['B2B', 'B2C', 'C2C']).default('B2C'),
  pricingMode: z.enum(['AUTO', 'CUSTOM']).default('AUTO'),
  customPrice: z.number().finite().positive().optional(),
  category: z.enum(['KIRANA', 'DAWAI', 'KAPDA', 'DAIRY', 'AUTO_PARTS', 'ELECTRONICS']).optional(),
  customCategory: z.string().trim().optional(),
  consigneeName: z.string().trim().min(1),
  consigneeContact: z.string().regex(/^\+91[6-9]\d{9}$/),
}).refine(data => data.pricingMode !== 'CUSTOM' || data.customPrice !== undefined, {
  message: 'A positive custom price is required', path: ['customPrice'],
})
