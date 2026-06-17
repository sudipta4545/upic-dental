import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Emergency Dental Request',
  description: 'Get matched with an available emergency dentist near you within 30 minutes.',
}

export default function IntakeLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
