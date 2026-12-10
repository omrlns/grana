import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { palette } from './palette'

type ColorPickerProps = {
  value: string
  onChange: (color: string) => void
  id?: string
}

export function ColorPicker({ value, onChange, id }: ColorPickerProps) {
  return (
    <div id={id} role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
      {palette.map((color) => {
        const selected = color.toLowerCase() === value.toLowerCase()
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color}
            onClick={() => onChange(color)}
            className={cn(
              'flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition',
              selected && 'ring-2 ring-foreground',
            )}
            style={{ backgroundColor: color }}
          >
            {selected && <Check className="size-4 text-white" />}
          </button>
        )
      })}
    </div>
  )
}
