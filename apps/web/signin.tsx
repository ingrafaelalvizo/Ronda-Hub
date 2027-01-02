import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, CloudOff, CloudUpload, Eye, EyeOff, LoaderCircle, Mail, Monitor, Server } from 'lucide-react'
import { codeOf, exchange, explain, pendingCarry, remember, session, waiting } from './account'
import { clearRecords, hasLocal, moveLocal, syncLocal, syncRecords } from './saves'
import type { UI } from './panels'

const firebase = () => import('./firebase')

// Swap the guest session for the account. Asks later only when both have progress.
export async function enterAccount(guest?: string, fresh = true) {
  const reply = await exchange(fresh)
  if (!reply?.me) return
  const to = reply.me.id
  if (guest && guest !== to) {
    const local = hasLocal(guest)
    if (reply.fresh) moveLocal(guest, to)
    else if (reply.offer || local)
      sessionStorage.setItem(waiting, JSON.stringify({ from: guest, server: !!reply.offer }))
  }
  return reply.me
}

export function CarryPanel({ ui }: { ui: UI }) {
  const { me } = ui.state
  const [busy, setBusy] = useState(false)
  async function answer(guest: boolean) {
    const carry = pendingCarry()
    setBusy(true)
    try {
      if (carry?.server) await session('carry', { guest })
      if (carry && guest) {
        moveLocal(carry.from, me.id)
      } else if (!guest) clearRecords()
      sessionStorage.removeItem(waiting)
      await syncLocal(me.id, () => {})
      void syncRecords(me.id)
      ui.close()
      ui.notify(
        guest ? 'This device’s progress was added to your account.' : 'Your account’s progress is ready.',
      )
    } catch (error) {
      ui.notify(explain(error))
      setBusy(false)
    }
  }
  return (
    <>
      <p>
        Welcome back, {me.name}. Your account already has progress, and you also played as a guest on this
        device. What should we do with the guest games?
      </p>
      <button className="primary" disabled={busy} onClick={() => void answer(false)}>
        Keep my account as it is
      </button>
      <button className="soft" disabled={busy} onClick={() => void answer(true)}>
        Add this device’s progress
      </button>
      <small>
        Adding combines your rounds and badges. Where both have a saved game, the one from this device is used
        if it is further along.
      </small>
    </>
  )
}

export function SyncLine({ ui }: { ui: UI }) {
  const { me, sync, temporary } = ui.state
  const [sent, setSent] = useState(false)
  const state = me.cloud ? (sync?.state ?? 'saving') : 'device'
  const view = {
    saved: { icon: <Check />, label: 'Saved', text: 'Your profile and progress are in your account.' },
    saving: { icon: <CloudUpload />, label: 'Saving', text: 'Sending your latest progress.' },
    device: me.cloud
      ? { icon: <CloudOff />, label: 'Not in the cloud yet', text: sync?.message ?? '' }
      : me.registered
        ? { icon: <Server />, label: 'Saved on this server', text: 'This account only works on this server.' }
        : {
            icon: <Monitor />,
            label: 'Only on this device',
            text: temporary
              ? 'Guest progress here can disappear when the site restarts.'
              : 'Clearing your browser removes your guest profile.',
          },
  }[state]
  return (
    <div className="syncCard" data-state={me.registered && !me.cloud ? 'saved' : state} data-testid="sync">
      {view.icon}
      <div>
        <strong role="status">{view.label}</strong>
        <small>{view.text}</small>
        {me.cloud && sync?.verify && (
          <small>
            Your email is not confirmed yet. You can keep playing.{' '}
            {sent ? (
              'We sent the link again. Check your spam folder too.'
            ) : (
              <button
                className="inline"
                onClick={async () => {
                  const ok = await firebase()
                    .then((f) => f.verifyEmail())
                    .catch(() => false)
                  if (ok) setSent(true)
                  else ui.notify('Could not send the email. Try again in a few minutes.')
                }}
              >
                Send the link again
              </button>
            )}
          </small>
        )}
      </div>
    </div>
  )
}

const tabs = [
  { id: 'create', label: 'Create account' },
  { id: 'signin', label: 'Sign in' },
] as const
type Tab = (typeof tabs)[number]['id']
const minimum = 8
// Opens this dialog, for example after moving from 127.0.0.1 to localhost.
export const signInLink = '#/sign-in'
export function SignIn({ ui, start }: { ui: UI; start: Tab }) {
  const { me, room, temporary } = ui.state
  const [tab, choose] = useState<Tab>(start)
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [shown, show] = useState(false)
  const [busy, setBusy] = useState<'email' | 'google' | 'reset'>()
  const [error, setError] = useState(''),
    [note, setNote] = useState(''),
    [local, offerLocal] = useState('')
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})
  const first = useRef<HTMLInputElement>(null)
  const id = useId()
  const creating = tab === 'create'
  useEffect(() => {
    // The dialog opens right after this and would focus its close button.
    first.current?.setAttribute('autofocus', '')
    first.current?.focus()
  }, [])
  if (me.registered || room)
    return <p>{room ? 'Leave your room first, then sign in.' : 'You are signed in as ' + me.name + '.'}</p>

  const clear = () => {
    setError('')
    setNote('')
  }
  function pick(next: Tab) {
    clear()
    choose(next)
  }
  function arrows(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const next = e.key === 'Home' ? 'create' : e.key === 'End' ? 'signin' : creating ? 'signin' : 'create'
    pick(next)
    buttons.current[next]?.focus()
  }
  async function run(kind: NonNullable<typeof busy>, work: () => Promise<unknown>) {
    clear()
    setBusy(kind)
    try {
      await work()
      if (kind === 'reset') {
        setNote(
          'If ' + email.trim() + ' has an account, a reset link is on its way. Check your spam folder too.',
        )
        setBusy(undefined)
        return
      }
    } catch (err) {
      setBusy(undefined)
      if (codeOf(err) === 'auth/unauthorized-domain' && location.hostname === '127.0.0.1') {
        const other = await firebase()
          .then((f) => f.localhostAddress())
          .catch(() => undefined)
        if (other) return offerLocal(other)
      }
      return setError(explain(err))
    }
    try {
      if (!(await enterAccount(me.id))) throw Error('Could not open your account. Please try again.')
      if (location.hash === signInLink) history.replaceState(null, '', location.pathname)
      location.reload()
    } catch (err) {
      // The site said no, for example outside a private test group. Do not stay half signed in.
      remember(undefined)
      await firebase()
        .then((f) => f.leave())
        .catch(() => {})
      setBusy(undefined)
      setError(explain(err))
    }
  }
  const Eyes = shown ? EyeOff : Eye
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Account" onKeyDown={arrows}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={id + t.id}
            ref={(node) => {
              buttons.current[t.id] = node
            }}
            aria-selected={tab === t.id}
            aria-controls={id + 'panel'}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => pick(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="fields" role="tabpanel" id={id + 'panel'} aria-labelledby={id + tab}>
        <small>
          {creating
            ? 'Keep your profile, favorites and game progress on every computer. What you did as a guest comes along.'
            : 'Your profile and progress load as soon as you are in.'}
        </small>
        <button
          type="button"
          className="soft googleButton"
          disabled={!!busy}
          onClick={() => void run('google', async () => (await firebase()).google())}
        >
          {busy === 'google' ? <LoaderCircle className="spin" /> : <GoogleMark />}
          Continue with Google
        </button>
        {local && (
          <div className="syncCard" role="alert">
            <Monitor />
            <div>
              <strong>Google needs a different address</strong>
              <small>
                It does not work on 127.0.0.1. Continue on localhost, the same Ronda on this computer. Your
                guest progress stays at this address. Signing in with email works right here.
              </small>
              <a className="inline" href={local + '/' + signInLink}>
                Continue on localhost
              </a>
            </div>
          </div>
        )}
        <div className="divider">or use your email</div>
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault()
            const address = email.trim()
            void run('email', async () => {
              const f = await firebase()
              await (creating ? f.createAccount(address, password) : f.signIn(address, password))
            })
          }}
        >
          <label>
            Email
            <input
              ref={first}
              type="email"
              name="email"
              autoComplete="email"
              required
              maxLength={254}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="passwordField">
            <label htmlFor={id + 'password'}>Password</label>
            <div>
              <input
                id={id + 'password'}
                type={shown ? 'text' : 'password'}
                name="password"
                autoComplete={creating ? 'new-password' : 'current-password'}
                aria-describedby={creating ? id + 'hint' : undefined}
                required
                minLength={creating ? minimum : undefined}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button type="button" aria-pressed={shown} onClick={() => show(!shown)}>
                <Eyes />
                {shown ? 'Hide' : 'Show'}
              </button>
            </div>
            {creating ? (
              <small id={id + 'hint'}>At least {minimum} characters.</small>
            ) : (
              <button
                type="button"
                className="inline"
                disabled={!!busy}
                onClick={() =>
                  email.trim()
                    ? void run('reset', async () => (await firebase()).resetPassword(email.trim()))
                    : (setError('Enter your email address first, then choose Forgot password.'),
                      first.current?.focus())
                }
              >
                Forgot password?
              </button>
            )}
          </div>
          {error && (
            <div className="formError" role="alert">
              {error}
            </div>
          )}
          {note && (
            <div className="formNote row" role="status">
              <Mail />
              {note}
            </div>
          )}
          <button className="primary" disabled={!!busy}>
            {busy === 'email' && <LoaderCircle className="spin" />}
            {creating ? 'Create my account' : 'Sign in'}
          </button>
        </form>
        <div className="spread">
          <button type="button" className="link" onClick={ui.close}>
            Keep playing as a guest
          </button>
          {!temporary && !creating && (
            <button type="button" className="link" onClick={() => ui.open('login')}>
              Use a player ID
            </button>
          )}
        </div>
      </div>
    </>
  )
}
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#ffc107"
        d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 24 12c3 0 5.800 1.100 7.900 3l5.700-5.700A20 20 0 1 0 43.600 20.500z"
      />
      <path
        fill="#ff3d00"
        d="m6.300 14.700 6.600 4.800A12 12 0 0 1 31.900 15l5.700-5.700a20 20 0 0 0-31.300 5.400z"
      />
      <path
        fill="#4caf50"
        d="M24 44c5.200 0 9.900-2 13.400-5.200l-6.200-5.200A12 12 0 0 1 12.700 28l-6.500 5A20 20 0 0 0 24 44z"
      />
      <path
        fill="#1976d2"
        d="M43.600 20.500H42V20H24v8h11.300a12 12 0 0 1-4.100 5.600l6.200 5.200c-.4.400 6.600-4.800 6.600-14.800 0-1.300-.1-2.400-.4-3.500z"
      />
    </svg>
  )
}
