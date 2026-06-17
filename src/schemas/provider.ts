import { z } from 'zod'

export const EmergencyServiceEnum = z.enum([
  'tooth_pain',
  'swelling_infection',
  'broken_tooth',
  'bleeding',
  'extraction',
  'root_canal',
  'other_emergency',
])

export const ProviderCreateSchema = z.object({
  practice_name: z.string().min(1).max(200),
  dentist_first: z.string().min(1).max(50).trim(),
  dentist_last: z.string().min(1).max(50).trim(),
  phone: z
    .string()
    .regex(/^\+1\d{10}$/, 'Phone must be in +1XXXXXXXXXX format'),
  email: z.string().email().toLowerCase(),
  address_street: z.string().min(1).max(200),
  address_city: z.string().min(1).max(100),
  address_state: z
    .string()
    .length(2, 'State must be a 2-letter code')
    .toUpperCase(),
  address_zip: z.string().regex(/^\d{5}$/, 'ZIP must be 5 digits'),
  service_radius_miles: z
    .number()
    .int()
    .min(1, 'Radius must be at least 1 mile')
    .max(100, 'Radius cannot exceed 100 miles'),
  emergency_services: z
    .array(EmergencyServiceEnum)
    .min(1, 'Select at least one emergency service'),
  accepts_new_patients: z.boolean().default(true),
  availability_notes: z.string().max(500).optional(),
})

export type ProviderCreateInput = z.infer<typeof ProviderCreateSchema>

export const ProviderUpdateSchema = z.object({
  practice_name: z.string().min(1).max(200).optional(),
  dentist_first: z.string().min(1).max(50).trim().optional(),
  dentist_last: z.string().min(1).max(50).trim().optional(),
  phone: z.string().regex(/^\+1\d{10}$/).optional(),
  email: z.string().email().toLowerCase().optional(),
  address_street: z.string().min(1).max(200).optional(),
  address_city: z.string().min(1).max(100).optional(),
  address_state: z.string().length(2).toUpperCase().optional(),
  address_zip: z.string().regex(/^\d{5}$/, 'ZIP must be 5 digits').optional(),
  service_radius_miles: z.number().int().min(1).max(100).optional(),
  emergency_services: z.array(EmergencyServiceEnum).min(1).optional(),
  accepts_new_patients: z.boolean().optional(),
  availability_notes: z.string().max(500).optional(),
  active: z.boolean().optional(),
})

export type ProviderUpdateInput = z.infer<typeof ProviderUpdateSchema>

export const AvailabilityToggleSchema = z.object({
  available: z.boolean(),
  note: z.string().max(200, 'Note must be 200 characters or fewer').optional(),
})

export type AvailabilityToggleInput = z.infer<typeof AvailabilityToggleSchema>
