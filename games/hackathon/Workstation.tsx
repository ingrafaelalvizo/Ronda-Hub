import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, File, Folder, Network, Shield, SquareTerminal, LockKeyhole } from 'lucide-react'
import { command, describe, slots, type App } from './commands'
import { childrenOf, guardInfo, guards, isLeaf, names, rules, type Action, type View } from './shared'

const apps = { Map: Network, Terminal: SquareTerminal, Files: Folder, Firewall: Shield }
type Entry = { line: string; result: string }
type Props = {
  s: View
  side: number
  node: number
  app: App
  open: (app: App) => void
  choose: (n: number) => void
  act: (a: Action) => void
  children: ReactNode
}

export function Workstation({ s, side, node: n, app, open, choose, act, children }: Props) {
  const network = s.sides[side],
    machine = network.nodes[n],
    home = side === s.me,
    setup = s.phase === 'setup'
  const [draft, type] = useState(''),
    [history, setHistory] = useState<Record<string, Entry[]>>({})
  const input = useRef<HTMLInputElement>(null),
    output = useRef<HTMLDivElement>(null)
  const id = side + '/' + n,
    log = history[id] ?? [],
    local = home && isLeaf(n)
  const active = s.steal?.side === side && s.steal.node === n
  const locked = setup && network.ready
  const status = describe(s, side, n)
  const execute = (line: string) => {
    const result = command(s, side, n, line)
    type('')
    setHistory((old) => ({
      ...old,
      [id]: line.toLowerCase() === 'clear' ? [] : [...log.slice(-25), { line, result: result.text }],
    }))
    if (result.app) open(result.app)
    if (result.select !== undefined) choose(result.select)
    if (result.action) {
      if (result.action.type === 'crack' || result.action.type === 'kick') input.current?.blur()
      act(result.action)
    }
  }
  const typing = app === 'Terminal' && !s.crack && !s.kick && !s.stun && !s.popups
  useEffect(() => {
    type('')
  }, [id, app])
  useEffect(() => {
    if (typing) input.current?.focus({ preventScroll: true })
    else input.current?.blur()
  }, [id, typing])
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight
  }, [id, app, history])
  const unlock = (
    <button type="button" className="hk-do" onClick={() => execute('unlock')}>
      <LockKeyhole size={16} />
      Solve lock
    </button>
  )
  return (
    <>
      <nav className="hk-dock" aria-label="Workstation">
        {Object.entries(apps).map(([key, Icon]) => (
          <button type="button" key={key} aria-pressed={app === key} onClick={() => open(key as App)}>
            <Icon size={16} />
            {key}
          </button>
        ))}
      </nav>
      {app === 'Map' ? (
        children
      ) : (
        <div className="hk-station">
          <div className="hk-path">
            <select aria-label="Current machine" value={n} onChange={(e) => choose(+e.currentTarget.value)}>
              {network.nodes.map((m, i) =>
                m.seen || i === n ? (
                  <option key={i} value={i}>
                    {names[i]}
                  </option>
                ) : null,
              )}
            </select>
            <span>{status}</span>
          </div>
          {app === 'Terminal' ? (
            <form
              className="hk-shell"
              onSubmit={(e) => {
                e.preventDefault()
                if (draft.trim()) execute(draft.trim())
              }}
            >
              <div className="hk-output" ref={output} role="log">
                <b>
                  Moth OS / {home ? 'You' : network.name} / {names[n]}
                </b>
                <div>{command(s, side, n, 'help').text}</div>
                {log.map(({ line, result }, i) => (
                  <div key={i}>
                    <b>› {line}</b>
                    <br />
                    {result}
                  </div>
                ))}
              </div>
              <label>
                <ChevronRight size={19} />
                <input
                  ref={input}
                  aria-label="Terminal command"
                  placeholder="Type help or ls"
                  value={draft}
                  maxLength={64}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => type(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Escape') open('Map')
                    if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      type(log.at(-1)?.line ?? '')
                    }
                  }}
                />
                <button type="submit">Run</button>
              </label>
            </form>
          ) : (
            <div className="hk-browser">
              {!machine.seen ? (
                <p>Open the previous link on the map first.</p>
              ) : app === 'Files' ? (
                !machine.open ? (
                  <>
                    <p>Files are locked. Complete the puzzle to see inside.</p>
                    {unlock}
                  </>
                ) : !isLeaf(n) ? (
                  <>
                    <p>Connected machines</p>
                    {childrenOf(n).map((i) => (
                      <button type="button" key={i} onClick={() => choose(i)}>
                        <Folder size={18} />
                        {names[i]}
                        <small>{network.nodes[i].open ? 'Open' : 'Locked'}</small>
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <p>
                      {machine.files ? 'Local archives' : 'This folder is empty.'}
                      {setup && ' · ' + s.pool + ' in tray'}
                    </p>
                    {slots(n, machine.files ?? 0).map((name, i) => (
                      <details key={name}>
                        <summary>
                          <File size={16} />
                          {name}
                        </summary>
                        <p>
                          Vault slot {i + 1} on {names[n]} ·{' '}
                          {home
                            ? 'Worth one point.'
                            : 'Transfer to verify. Decoys look just like real files.'}
                        </p>
                      </details>
                    ))}
                    {setup ? (
                      <div>
                        <button
                          type="button"
                          disabled={locked || !machine.files}
                          onClick={() => execute('take')}
                        >
                          Take one
                        </button>
                        <button type="button" disabled={locked || !s.pool} onClick={() => execute('put')}>
                          Store one
                        </button>
                      </div>
                    ) : home ? (
                      <button type="button" disabled={s.drop === n} onClick={() => execute('drop')}>
                        {s.drop === n ? 'Receiving stolen files' : 'Route loot here'}
                      </button>
                    ) : (
                      !!machine.files && (
                        <button type="button" className="hk-do" onClick={() => execute('steal')}>
                          {active
                            ? 'Pull · ' + Math.floor((100 * s.steal!.done) / rules.steal) + '%'
                            : 'Start transfer'}
                        </button>
                      )
                    )}
                  </>
                )
              ) : (
                <>
                  <p>{machine.guard ? guardInfo[machine.guard].text : 'Standard access lock'}</p>
                  {setup && local ? (
                    <>
                      <p>Choose a defence to move here. Occupied slots swap.</p>
                      {guards.map((g, i) => (
                        <button
                          type="button"
                          key={i}
                          disabled={locked || s.posts[i] === n}
                          onClick={() => execute('post ' + (i + 1))}
                        >
                          <Shield size={16} />
                          {i + 1} · {guardInfo[g].name}
                          <small>{names[s.posts[i]]}</small>
                        </button>
                      ))}
                    </>
                  ) : home ? (
                    <>
                      {network.visits
                        .filter((v) => v.node === n)
                        .map((v) => (
                          <p key={v.who}>
                            {s.sides[v.who].name} · {v.doing}
                          </p>
                        ))}
                      {local && machine.leaked ? (
                        <button type="button" disabled={s.kickAt > s.t} onClick={() => execute('kick')}>
                          {s.kickAt > s.t
                            ? 'Recharging · ' + Math.ceil((s.kickAt - s.t) / 1000) + 's'
                            : 'Kick and reset lock'}
                        </button>
                      ) : (
                        <p>
                          {local ? 'No exposed password.' : 'Choose a PC or server to manage its protection.'}
                        </p>
                      )}
                    </>
                  ) : machine.open ? (
                    <p>Access granted. Open Files to continue.</p>
                  ) : (
                    unlock
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}
