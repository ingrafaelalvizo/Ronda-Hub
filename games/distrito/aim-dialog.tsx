import { useEffect, useRef } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { baseline, ranges, type Look } from './aim'

export function AimDialog({
  look,
  apply,
  close,
}: {
  look: Look
  apply: (v: Look) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={dialog} className="rd-options" aria-label="Aim and view" onCancel={close}>
      <h2>
        <SlidersHorizontal size={19} /> Aim and view
      </h2>
      {ranges.map(([k, label, min, max]) => (
        <label key={k}>
          {label}
          <output>
            {look[k]}
            {k === 'fov' ? '°' : '%'}
          </output>
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={1}
            value={look[k]}
            onChange={(e) => apply({ ...look, [k]: Number(e.target.value) })}
          />
        </label>
      ))}
      <label>
        Invert vertical aim
        <input
          type="checkbox"
          checked={look.invert}
          onChange={(e) => apply({ ...look, invert: e.target.checked })}
        />
      </label>
      <label>
        Killcam after a gunfight
        <input
          type="checkbox"
          checked={look.killcam}
          onChange={(e) => apply({ ...look, killcam: e.target.checked })}
        />
      </label>
      <p>Changes apply immediately. The match keeps running.</p>
      <footer>
        <button type="button" onClick={() => apply({ ...baseline })}>
          Defaults
        </button>
        <button type="button" onClick={close}>
          Done
        </button>
      </footer>
    </dialog>
  )
}
