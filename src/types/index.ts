// ── Case ──────────────────────────────────────────────────────────────────────

export type CaseStatus =
  | 'new_unassigned'
  | 'matched_outreach_pending'
  | 'outreach_expired'
  | 'no_match'
  | 'no_acceptance'
  | 'provider_accepted'
  | 'handed_off'
  | 'contacted'
  | 'appointment_scheduled'
  | 'closed'
  | 'duplicate'
  | 'doctor_assigned'
  | 'appointment_confirmed'
  | 'patient_cancelled'
  | 'patient_unreachable'

export type Urgency = 'urgent' | 'same_day' | 'next_day'

export type RiskLevel = 'critical' | 'high' | 'medium' | 'low'

export type IssueCategory = string

// ── Provider ──────────────────────────────────────────────────────────────────

export type EmergencyService = string

export interface Doctor {
  id: string
  first_name: string
  last_name: string
  active: boolean
}

// ── Outreach ──────────────────────────────────────────────────────────────────

export type OutreachChannel = 'sms' | 'email'

export type OutreachStatus =
  | 'sent'
  | 'delivered'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'filled'
  | 'failed'

// ── Notification ──────────────────────────────────────────────────────────────

export type NotificationStatus = 'sent' | 'delivered' | 'failed'

// ── Geo ───────────────────────────────────────────────────────────────────────

export interface LatLng {
  lat: number
  lng: number
}

// ── API response shapes ───────────────────────────────────────────────────────

export interface CaseListItem {
  id: string
  case_number: string
  status: CaseStatus
  urgency: Urgency
  risk_level: RiskLevel
  issue_categories: IssueCategory[]
  patient_first: string
  patient_zip: string
  elapsed_minutes: number
  created_at: string
  duplicate_score?: number | null
  duplicate_flagged?: boolean
}

export interface CaseDetail extends CaseListItem {
  patient_last: string
  patient_phone: string
  patient_email: string
  issue_other_text: string | null
  insurance_text: string | null
  photo_url: string | null
  accepted_provider_id: string | null
  updated_at: string
  handed_off_at: string | null
  closed_at: string | null
  status_history: StatusHistoryEntry[]
  matches: MatchResult[]
  outreach_logs: OutreachLogEntry[]
  notes: CaseNoteEntry[]
}

export interface StatusHistoryEntry {
  id: string
  from_status: CaseStatus | null
  to_status: CaseStatus
  changed_by: string
  actor_type: string
  note: string | null
  created_at: string
}

export interface MatchResult {
  rank: number
  provider_id: string
  practice_name: string
  dentist_name: string
  distance_miles: number
  matched_services: EmergencyService[]
  score: number
  rationale: MatchRationale
}

export interface MatchRationale {
  distance_miles: number
  distance_score: number
  service_overlap_score: number
  recency_score: number
  performance_score: number
  capacity_score: number
  total_score: number
  filters_passed: {
    active: boolean
    available: boolean
    within_radius: boolean
    service_overlap: boolean
    not_already_accepted: boolean
    has_capacity: boolean
    is_open: boolean
  }
}

export interface OutreachLogEntry {
  id: string
  provider_id: string
  channel: OutreachChannel
  status: OutreachStatus
  sent_at: string
  responded_at: string | null
}

export interface CaseNoteEntry {
  id: string
  author_id: string
  author: string
  body: string
  follow_up: boolean
  created_at: string
  replies?: CaseNoteEntry[]
}

// ── Provider ──────────────────────────────────────────────────────────────────

export interface ProviderListItem {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  doctors: { first_name: string; last_name: string }[]
  address_city: string
  address_state: string
  service_radius_miles: number
  emergency_services: EmergencyService[]
  available: boolean
  stale: boolean
  available_updated_at: string | null
  active: boolean
}

// ── Worker job payloads ───────────────────────────────────────────────────────

export interface MatchJobPayload {
  caseId: string
}

export interface OutreachJobPayload {
  caseId: string
  providerIds: string[]
}

export interface NotificationJobPayload {
  caseId: string
}

export interface FollowupJobPayload {
  caseId: string
}

export interface DuplicateJobPayload {
  caseId: string
}

// ── Socket.io events ──────────────────────────────────────────────────────────

export interface SocketEvents {
  'case.created': { caseId: string; caseNumber: string; urgency: Urgency; status: CaseStatus }
  'case.status_changed': { caseId: string; fromStatus: CaseStatus | null; toStatus: CaseStatus; alert?: string }
  'case.matched': { caseId: string; matchCount: number }
  'case.no_match': { caseId: string }
  'case.accepted': { caseId: string; providerId: string }
  'case.handed_off': { caseId: string; caseNumber: string; providerName: string }
  'case.outreach_expired': { caseId: string; caseNumber: string }
  'case.no_acceptance': { caseId: string; caseNumber: string }
  'provider.availability_changed': { providerId: string; available: boolean }
}

// ── Intake ────────────────────────────────────────────────────────────────────

export interface ProviderOption {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  address_city: string
  address_state: string
  phone: string
  emergency_services: string[]
  distance_miles: number
}

export interface CaseStatusApiResponse {
  status: string
  case_number: string
  needs_selection: boolean
  has_active_outreach: boolean
  has_prior_decline: boolean
  has_expired_outreach: boolean
  selection_providers: ProviderOption[]
  current_outreach: { practice_name: string; notified_at: string } | null
  accepted_provider: {
    practice_name: string
    dentist_first: string
    dentist_last: string
    phone: string
    distance_miles: number | null
  } | null
}

// ── Provider dashboard ────────────────────────────────────────────────────────

export interface ProviderOutreachLog {
  id: string
  channel: string
  status: string
  sent_at: string
  responded_at: string | null
  token_expires_at: string | null
  doctor: Doctor | null
  case: {
    id: string
    case_number: string
    urgency: string
    issue_categories: string[]
    patient_zip: string
    status: string
    created_at: string
    appointment_at: string | null
    last_note: string | null
  }
}

export interface ProviderProfile {
  id: string
  practice_name: string
  doctors: Doctor[]
  phone: string
  email: string
  address_street: string
  address_city: string
  address_state: string
  address_zip: string
  service_radius_miles: number
  emergency_services: string[]
  availability_notes: string | null
  accepts_new_patients: boolean
  available: boolean
  available_updated_at: string | null
  outreach_logs: ProviderOutreachLog[]
}

// ── Doctor management ─────────────────────────────────────────────────────────

export interface DoctorListItem {
  id: string
  first_name: string
  last_name: string
  practice_name: string
  provider_id: string
  active: boolean
  created_at: string
}

export interface ProviderScheduleEntry {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  lunch_start: string | null
  lunch_end: string | null
  active: boolean
}

export interface ProviderCapacityData {
  daily_capacity: number
  weekly_capacity: number
  max_open_cases: number
  same_day_slots: number
  current_open_cases: number
}

export interface ProviderPerformanceData {
  acceptance_rate: number
  avg_response_minutes: number
  avg_handoff_minutes: number
  completion_rate: number
  patient_rating: number
  no_show_rate: number
  updated_at: string
}

export interface DoctorAssignmentEntry {
  id: string
  case_id: string
  doctor_id: string
  assigned_by: string
  mode: string
  reason: string | null
  created_at: string
}

export interface PatientSurveyData {
  rating: number
  received_treatment: boolean
  would_recommend: boolean
  comments: string | null
  submitted_at: string
}

// ── Admin panel ───────────────────────────────────────────────────────────────

export interface ProviderAdminDetail extends ProviderListItem {
  phone: string
  email: string
  address_street: string
  address_zip: string
  availability_notes: string | null
  accepts_new_patients: boolean
  availability_toggle_url: string
  created_at: string
  updated_at: string
  doctors: Doctor[]
}

export interface CaseAdminDetail {
  id: string
  case_number: string
  status: string
  urgency: string
  risk_level: string
  issue_categories: string[]
  issue_other_text: string | null
  patient_first: string
  patient_last: string
  patient_phone: string
  patient_email: string
  patient_zip: string
  patient_address_street: string | null
  patient_address_city: string | null
  patient_address_state: string | null
  patient_dob: string | null
  patient_sex: string | null
  patient_user: {
    id: string
    name: string
    dob: string | null
    sex: string | null
    phone: string | null
    address_street: string | null
    address_city: string | null
    address_state: string | null
    address_zip: string | null
  } | null
  insurance_text: string | null
  photo_url: string | null
  ops_notes: string | null
  created_at: string
  updated_at: string
  handed_off_at: string | null
  appointment_at: string | null
  closed_at: string | null
  accepted_provider: {
    id: string
    practice_name: string
    dentist_first: string
    dentist_last: string
    phone: string
    email: string
    address_city: string
    address_state: string
  } | null
  status_history: {
    id: string
    from_status: string | null
    to_status: string
    changed_by: string
    actor_type: string
    note: string | null
    created_at: string
  }[]
  matches: {
    id: string
    rank: number
    score: number
    distance_miles: number
    matched_services: string[]
    provider: {
      id: string
      practice_name: string
      dentist_first: string
      dentist_last: string
      address_city: string
      address_state: string
      available: boolean
    }
  }[]
  outreach_logs: {
    id: string
    channel: string
    status: string
    sent_at: string
    responded_at: string | null
    provider: {
      id: string
      practice_name: string
      dentist_first: string
      dentist_last: string
    }
  }[]
  notes: CaseNoteEntry[]
  follow_up_responses: { id: string; channel: string; received_care: boolean | null; received_at: string }[]
}

export interface CasesApiResponse {
  cases: CaseListItem[]
  total: number
  page: number
  per_page: number
}

// ── Dashboard stats ───────────────────────────────────────────────────────────

export interface DashboardStats {
  today: {
    cases_submitted: number
    cases_handed_off: number
    cases_pending: number
    cases_no_match: number
    avg_time_to_handoff_minutes: number | null
    provider_acceptance_rate: number | null
    sla_compliance_rate: number | null
  }
  active_providers: number
  available_providers: number
}
