'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { io as socketIO } from 'socket.io-client'
import type { Socket } from 'socket.io-client'

interface RealtimeCtx {
  caseEventTick: number
  providerEventTick: number
}

const RealtimeContext = createContext<RealtimeCtx>({ caseEventTick: 0, providerEventTick: 0 })

export function useRealtimeTick() {
  return useContext(RealtimeContext)
}

// All 9 events from ARCHITECTURE §8.2
const CASE_EVENTS = [
  'case.created',
  'case.status_changed',
  'case.matched',
  'case.no_match',
  'case.accepted',
  'case.handed_off',
  'case.outreach_expired',
  'case.no_acceptance',
] as const

const PROVIDER_EVENTS = ['provider.availability_changed'] as const

export function RealTimeProvider({ children }: { children: React.ReactNode }) {
  const [caseEventTick, setCaseTick] = useState(0)
  const [providerEventTick, setProviderTick] = useState(0)
  const socketRef = useRef<Socket | null>(null)

  useEffect(() => {
    const socket = socketIO({
      path: '/api/socket',
      transports: ['websocket'],
      withCredentials: true,
    })

    socketRef.current = socket

    for (const event of CASE_EVENTS) {
      socket.on(event, () => setCaseTick((t) => t + 1))
    }
    for (const event of PROVIDER_EVENTS) {
      socket.on(event, () => setProviderTick((t) => t + 1))
    }

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  return (
    <RealtimeContext.Provider value={{ caseEventTick, providerEventTick }}>
      {children}
    </RealtimeContext.Provider>
  )
}
