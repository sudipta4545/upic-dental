'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'

export interface BottomNavItem {
  href: string
  label: string
  exact?: boolean
  icon: React.ReactNode
}

interface Props {
  items: BottomNavItem[]
  signOutCallbackUrl: string
}

export default function BottomNav({ items, signOutCallbackUrl }: Props) {
  const pathname = usePathname()

  function isActive(href: string, exact?: boolean) {
    return exact ? pathname === href : pathname.startsWith(href)
  }

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden"
      aria-label="Bottom navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Blur backdrop */}
      <div className="absolute inset-0 bg-white/90 backdrop-blur-xl border-t border-white/50 shadow-lg" />

      <div className="relative flex items-stretch justify-around">
        {items.map(({ href, label, exact, icon }) => {
          const active = isActive(href, exact)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors duration-150 active:scale-95 ${
                active ? 'text-teal-600 font-semibold' : 'text-gray-400 hover:text-gray-600'
              }`}
              style={{ minHeight: '56px' }}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-xl transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white scale-110 shadow-md'
                    : 'text-gray-400'
                }`}
              >
                {icon}
              </span>
              {label}
            </Link>
          )
        })}

        {/* Sign out */}
        <button
          onClick={() => signOut({ callbackUrl: signOutCallbackUrl })}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium text-gray-400 hover:text-gray-600 transition-colors duration-150 active:scale-95"
          style={{ minHeight: '56px' }}
          aria-label="Sign out"
        >
          <span className="flex h-7 w-7 items-center justify-center">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
            </svg>
          </span>
          Sign out
        </button>
      </div>
    </nav>
  )
}
