'use client'

import { createContext, useContext } from 'react'
import { DEFAULT_SERVICE_LABELS, DEFAULT_ISSUE_LABELS } from './labelDefaults'

type LabelsContextValue = {
  serviceLabels: Record<string, string>
  issueLabels: Record<string, string>
}

const LabelsContext = createContext<LabelsContextValue>({
  serviceLabels: DEFAULT_SERVICE_LABELS,
  issueLabels: DEFAULT_ISSUE_LABELS,
})

export function LabelsProvider({
  serviceLabels,
  issueLabels,
  children,
}: {
  serviceLabels: Record<string, string>
  issueLabels: Record<string, string>
  children: React.ReactNode
}) {
  return (
    <LabelsContext.Provider value={{ serviceLabels, issueLabels }}>
      {children}
    </LabelsContext.Provider>
  )
}

export function useLabels(): LabelsContextValue {
  return useContext(LabelsContext)
}
