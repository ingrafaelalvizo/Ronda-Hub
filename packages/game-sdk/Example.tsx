import type { GameProps } from './index'
export default function Example({ state, paused, send }: GameProps) {
  return (
    <button disabled={paused || !state?.joined} onClick={() => send({ type: 'done' })}>
      Terminar
    </button>
  )
}
