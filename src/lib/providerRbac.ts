// providerRole from JWT: owner | manager | front_desk | dentist | undefined
// undefined = legacy provider account with no ProviderUser row (treat as owner)

export type ProviderRole = 'owner' | 'manager' | 'front_desk' | 'dentist'

export function canManageUsers(role: string | undefined): boolean {
  return !role || role === 'owner'
}

export function canAssignDoctors(role: string | undefined): boolean {
  return !role || role === 'owner' || role === 'manager' || role === 'front_desk'
}

export function canManageAvailability(role: string | undefined): boolean {
  return !role || role === 'owner' || role === 'manager'
}

export function canViewAnalytics(role: string | undefined): boolean {
  return !role || role === 'owner' || role === 'manager'
}

export function canViewCases(role: string | undefined): boolean {
  return true // all roles
}
