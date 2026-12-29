import { Check, Moon, Sun } from 'lucide-react'
import { useState } from 'react'

const THEMES = [
  { value: 'light', label: 'Light', description: 'Use a bright interface', Icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Use a darker interface', Icon: Moon },
]

// index.html sets the starting theme before the first paint, so the page never flashes.
export default function ThemeSwitch({ variant = 'compact' }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light')

  function choose(value) {
    document.documentElement.setAttribute('data-theme', value)
    localStorage.setItem('careerdock.theme', value)
    setTheme(value)
  }

  // The authenticated dashboard uses one compact icon with the next action.
  // Auth screens keep their existing two-option control.
  if (variant === 'icon') {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    const Icon = nextTheme === 'light' ? Sun : Moon
    const label = `Switch to ${nextTheme} mode`
    return (
      <button type="button" className="dashboard-theme-toggle" aria-label={label}
        title={label} onClick={() => choose(nextTheme)}>
        <Icon size={18} aria-hidden="true" />
      </button>
    )
  }

  if (variant === 'appearance') {
    return (
      <div className="settings-theme-options" role="group" aria-label="Appearance preference">
        {THEMES.map(({ value, label, description, Icon }) => (
          <button
            key={value}
            type="button"
            className="settings-theme-option"
            aria-label={`${label} theme`}
            aria-pressed={theme === value}
            onClick={() => choose(value)}
          >
            <Icon size={22} aria-hidden="true" />
            <span className="settings-theme-copy">
              <strong>{label}</strong>
              <span>{description}</span>
            </span>
            {theme === value && <Check size={18} aria-hidden="true" />}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {THEMES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={`${label} theme`}
          aria-pressed={theme === value}
          onClick={() => choose(value)}
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}
