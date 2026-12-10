import { createElement } from 'react'
import { cn } from '@/lib/utils'
import { getCategoryIcon } from './icons'

export function CategoryIcon({ icon, color, className }: { icon: string; color: string; className?: string }) {
  return (
    <span
      className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-white', className)}
      style={{ backgroundColor: color }}
    >
      {createElement(getCategoryIcon(icon), { className: 'size-4' })}
    </span>
  )
}
