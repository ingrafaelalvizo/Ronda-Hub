import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X } from 'lucide-react'
import type { Player } from '../../packages/game-sdk'

const faces = [
  ['#b6a3ff', '#232237', '#ffdc62'],
  ['#ffd187', '#ed763b', '#301a25'],
  ['#90d6ff', '#f4f5ff', '#19233e'],
  ['#ff9fba', '#622c56', '#ffd982'],
  ['#9adcca', '#16504e', '#e6ff86'],
  ['#e1ef7b', '#748f45', '#151c29'],
  ['#ffa888', '#ffe7c6', '#30262d'],
  ['#a7aaf9', '#4652cf', '#ffe6ee'],
]
export function Avatar({
  user,
  size = 40,
  online,
}: {
  user: Pick<Player, 'avatar' | 'name'>
  size?: number
  online?: boolean
}) {
  const i = user.avatar % faces.length,
    [bg, body, eyes] = faces[i < 0 ? 0 : i]
  return (
    <span className="avatar" title={user.name} style={{ width: size, height: size, background: bg }}>
      <svg width="100%" height="100%" viewBox="0 0 48 48" fill={body} aria-hidden="true">
        {i % 3 === 0 ? (
          <path d="M7 24L7 9Q7 6 10 8L21 16H27L37 8Q41 5 41 10V25Z" />
        ) : i % 3 === 1 ? (
          <>
            <circle cx="12" cy="17" r="8" />
            <circle cx="36" cy="17" r="8" />
          </>
        ) : (
          <path d="M15 19Q4 3 12 2Q17 1 22 17H25Q28 1 34 2Q41 4 33 21Z" />
        )}
        <path d="M6 48V30C6 8 42 8 42 30V48Z" />
        <ellipse cx="16" cy="27" fill={eyes} rx="3.1" ry="4.2" />
        <ellipse cx="32" cy="27" fill={eyes} rx="3.1" ry="4.2" />
        <path d="M21 32q3 4 6 0" fill="none" stroke={eyes} strokeWidth="2" strokeLinecap="round" />
        {i % 2 === 0 && <path fill="#ff9389" d="M10 31h5v2h-5zM33 31h5v2h-5z" />}
      </svg>
      {online != null && <i className={online ? 'online' : ''} />}
    </span>
  )
}
export function Faces({ index, onChange }: { index: number; onChange: (i: number) => void }) {
  return (
    <div className="faces">
      {faces.map((_, i) => (
        <button
          aria-label={'Avatar ' + (i + 1)}
          aria-pressed={index === i}
          key={i}
          onClick={() => onChange(i)}
          type="button"
        >
          <Avatar size={38} user={{ name: '', avatar: i }} />
        </button>
      ))}
    </div>
  )
}
export function Icon({
  label,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button type="button" className="icon" aria-label={label} title={label} {...rest}>
      {children}
    </button>
  )
}
export function Modal({ children, title, close }: { children: ReactNode; title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    if (document.pointerLockElement) document.exitPointerLock()
    node.showModal()
    // Start where the dialog wants an answer instead of on its close button.
    node.querySelector<HTMLElement>('[data-first]')?.focus()
    return () => node.close()
  }, [])
  return (
    <dialog
      className="dialog"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inside">
        <div className="spread">
          <h2>{title}</h2>
          <Icon label="Close" onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export const titleCase = (str: string) => str.charAt(0).toUpperCase() + str.slice(1)
export async function copy(text: string, notify: (s: string) => void) {
  try {
    await navigator.clipboard.writeText(text)
    notify('Copied to clipboard')
  } catch {
    window.prompt('Copy this text', text)
  }
}
