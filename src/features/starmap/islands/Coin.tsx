/** Learned: a gold coin with a tick, on the corner of its button (stoa-frontend#859). */
import { Check } from 'lucide-react'

export function Coin({ phone, className = '' }: { phone: boolean; className?: string }) {
  return (
    <span className={`isle-coin ${className}`} data-phone={phone || undefined} aria-hidden="true">
      <Check size={phone ? 13 : 19} strokeWidth={4} />
    </span>
  )
}
