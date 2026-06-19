import { z } from 'zod'

export const IssueCategoryEnum = z.string()

export const UrgencyEnum = z.enum(['urgent', 'same_day', 'next_day'])

// E.164 US phone — accepts +1XXXXXXXXXX
const usPhoneE164 = z
  .string()
  .regex(/^\+1\d{10}$/, 'Phone must be a valid US number in +1XXXXXXXXXX format')

export const CaseCreateSchema = z
  .object({
    zip: z.string().regex(/^\d{5}$/, 'ZIP code must be exactly 5 digits'),
    address_street: z.string().max(200).optional(),
    address_city: z.string().max(100).optional(),
    address_state: z.string().max(2).optional(),
    patient_dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    patient_sex: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
    issue_categories: z
      .array(IssueCategoryEnum)
      .min(1, 'Select at least one issue type'),
    issue_other_text: z
      .string()
      .max(500, 'Description must be 500 characters or fewer')
      .optional(),
    urgency: UrgencyEnum,
    patient_first: z
      .string()
      .min(1, 'First name is required')
      .max(50, 'First name must be 50 characters or fewer')
      .trim(),
    patient_last: z
      .string()
      .min(1, 'Last name is required')
      .max(50, 'Last name must be 50 characters or fewer')
      .trim(),
    patient_phone: usPhoneE164,
    patient_email: z.string().email('Enter a valid email address').toLowerCase(),
    insurance_text: z
      .string()
      .max(100, 'Insurance provider must be 100 characters or fewer')
      .optional(),
    selected_provider_id: z.string().uuid().optional(),
  })
  .refine(
    (data) =>
      !data.issue_categories.includes('other') ||
      (data.issue_other_text !== undefined && data.issue_other_text.trim().length > 0),
    {
      message: 'Please describe your issue when selecting "Other"',
      path: ['issue_other_text'],
    }
  )

export type CaseCreateInput = z.infer<typeof CaseCreateSchema>

export const CaseUpdateSchema = z.object({
  status: z
    .enum([
      'new_unassigned',
      'matched_outreach_pending',
      'outreach_expired',
      'no_match',
      'no_acceptance',
      'provider_accepted',
      'handed_off',
      'contacted',
      'appointment_scheduled',
      'closed',
      'duplicate',
    ])
    .optional(),
  accepted_provider_id: z.string().uuid().nullable().optional(),
  ops_notes: z.string().max(5000).optional(),
})

export type CaseUpdateInput = z.infer<typeof CaseUpdateSchema>

export const CaseNoteSchema = z.object({
  body: z
    .string()
    .min(1, 'Note cannot be empty')
    .max(2000, 'Note must be 2000 characters or fewer'),
  followUp: z.boolean().optional(),
  parentId: z.string().uuid().optional(),
})

export type CaseNoteInput = z.infer<typeof CaseNoteSchema>

export const CaseListQuerySchema = z.object({
  status: z
    .enum([
      'new_unassigned',
      'matched_outreach_pending',
      'outreach_expired',
      'no_match',
      'no_acceptance',
      'provider_accepted',
      'handed_off',
      'contacted',
      'appointment_scheduled',
      'closed',
      'duplicate',
    ])
    .optional(),
  urgency: z.enum(['urgent', 'same_day', 'next_day']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(25),
})

export type CaseListQuery = z.infer<typeof CaseListQuerySchema>
