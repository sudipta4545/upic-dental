'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_SERVICE_LABELS, DEFAULT_ISSUE_LABELS } from './labelDefaults'

type LabelsContextValue = {
  serviceLabels: Record<string, string>
  issueLabels: Record<string, string>
  outreachExpiryMinutes: number
}

const LabelsContext = createContext<LabelsContextValue>({
  serviceLabels: DEFAULT_SERVICE_LABELS,
  issueLabels: DEFAULT_ISSUE_LABELS,
  outreachExpiryMinutes: 15,
})

export function LabelsProvider({
  serviceLabels,
  issueLabels,
  outreachExpiryMinutes,
  children,
}: {
  serviceLabels: Record<string, string>
  issueLabels: Record<string, string>
  outreachExpiryMinutes: number
  children: React.ReactNode
}) {
  return (
    <LabelsContext.Provider value={{ serviceLabels, issueLabels, outreachExpiryMinutes }}>
      {children}
    </LabelsContext.Provider>
  )
}

export function useLabels(): LabelsContextValue {
  return useContext(LabelsContext)
}
