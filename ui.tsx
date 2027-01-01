import React from 'react'
import { Alert, Button, Input, Skeleton } from 'antd'
import { MoonOutlined, SunOutlined } from '@ant-design/icons'

export type Mode = 'light' | 'dark'
export type TabKey = 'overview' | 'report' | 'login' | 'country'
export type TabMessage = ['success' | 'warning' | 'error', string]

export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString())

export const ThemeToggle = ({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) => (
  <div className="dn-theme" role="group" aria-label="Color mode">
    <button type="button" className={mode === 'light' ? 'on' : ''} onClick={() => setMode('light')}><SunOutlined /> Light</button>
    <button type="button" className={mode === 'dark' ? 'on' : ''} onClick={() => setMode('dark')}><MoonOutlined /> Dark</button>
  </div>
)

export const Kpi = ({ label, value, unit, hint, tone = 'blue', meter, high, featured, icon }: {
  label: string; value: React.ReactNode; unit?: string; hint?: React.ReactNode
  tone?: 'ok' | 'warn' | 'bad' | 'blue' | 'dim'; meter?: number; high?: boolean
  featured?: boolean; icon?: React.ReactNode
}) => (
  <div className={`dn-kpi tone-${tone}${featured ? ' is-featured' : ''}`}>
    {icon && <span className="dn-kpi-icon">{icon}</span>}
    <span className="dn-label">{label}</span>
    <span className="dn-kpi-value">{value}{unit && <small>{unit}</small>}</span>
    {hint && <span className="dn-kpi-hint">{hint}</span>}
    {meter !== undefined && (
      <div className={`dn-meter${high ? ' is-high' : ''}`}><i style={{ width: `${Math.max(2, Math.min(100, meter))}%` }} /></div>
    )}
  </div>
)

export const Choice = <T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void
  options: { value: T; name: React.ReactNode; desc?: React.ReactNode }[]
}) => (
  <div className="dn-choice" role="radiogroup">
    {options.map(o => (
      <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
        className={`dn-choice-opt${value === o.value ? ' on' : ''}`} onClick={() => onChange(o.value)}>
        <span className="dn-radio" />
        <span className="dn-choice-name">{o.name}</span>
        {o.desc && <span className="dn-choice-desc">{o.desc}</span>}
      </button>
    ))}
  </div>
)

// ── Shared by the settings tabs ───────────────────────────────────────────────

/** One request of a tab. Resolves to null data and an error text when it fails. */
export async function tabRequest<T>(ajaxUrl: string, nonce: string, action: string, data: unknown):
  Promise<{ data: T | null; on: boolean; messages: TabMessage[] }> {
  const failed = (text: string) => ({ data: null, on: true, messages: [['error', text]] as TabMessage[] })
  try {
    const res = await fetch(ajaxUrl, {
      method: 'POST',
      body: new URLSearchParams({ action: `ddosnull_shield_${action}`, nonce, data: JSON.stringify(data) }),
    })
    const json = await res.json().catch(() => null)
    if (json?.success) return json.data
    // WordPress answers -1 when the page has been open for longer than a day.
    return failed(typeof json?.data === 'string' ? json.data : res.status === 403 ? 'This page is out of date. Please reload it.' : `The server answered with an error (HTTP ${res.status}).`)
  } catch {
    return failed('Network error.')
  }
}

export interface TabProps { ajaxUrl: string; nonce: string; active: boolean; mode: Mode }

/** Loads a tab's data, again each time the tab is opened unless it has unsaved changes. */
export function useTab<T>({ ajaxUrl, nonce, active }: TabProps, tab: TabKey, dirty: boolean, extra?: object) {
  const [data, setData] = React.useState<T | null>(null)
  const [on, setOn] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [messages, setMessages] = React.useState<TabMessage[]>([])
  const latest = React.useRef(0)

  const send = async (action: string, body: unknown) => {
    const id = ++latest.current
    setBusy(true)
    const answer = await tabRequest<T>(ajaxUrl, nonce, action, body)
    if (id !== latest.current) return // A newer request is on its way.
    setBusy(false)
    setMessages(answer.messages)
    if (answer.data) {
      setData(answer.data)
      setOn(answer.on)
    }
  }
  const key = JSON.stringify(extra ?? {})
  React.useEffect(() => {
    if (active && !dirty) send('tab', { tab, ...extra })
  }, [active, key])

  return { data, on, busy, messages, send }
}

export const TabLoading = ({ messages }: { messages: TabMessage[] }) => (
  <section className="dn-panel"><div className="dn-panel-body">
    {messages.length ? <Messages messages={messages} /> : <Skeleton active paragraph={{ rows: 8 }} />}
  </div></section>
)

export const Messages = ({ messages }: { messages: TabMessage[] }) => (
  <>{messages.map(([type, text]) => <Alert key={text} type={type} message={text} showIcon />)}</>
)

export const SwitchedOff = () => (
  <Alert type="warning" showIcon message="ddosNull Shield is switched off in the settings on the Dashboard tab, so nothing on this tab is active." />
)

export const Setting = ({ title, desc, control, children }: {
  title: React.ReactNode; desc?: React.ReactNode; control?: React.ReactNode; children?: React.ReactNode
}) => (
  <div className="dn-setting">
    <div>
      <div className="dn-setting-title">{title}</div>
      {desc && <div className="dn-setting-desc">{desc}</div>}
    </div>
    {control}
    {children && <div className="dn-setting-full" style={{ marginTop: 6 }}>{children}</div>}
  </div>
)

/** Stays at the bottom of the screen; also shows what the last save answered. */
export const SaveBar = ({ dirty, busy, messages, summary, onReset, save }: {
  dirty: boolean; busy: boolean; messages: TabMessage[]; summary?: React.ReactNode; onReset: () => void; save: React.ReactNode
}) => {
  const saved = !dirty && messages.find(m => m[0] === 'success')
  if (!dirty && !messages.length) return null
  return (
    <div className="dn-savebar">
      <Messages messages={messages.filter(m => m[0] !== 'success')} />
      <div className="dn-savebar-row">
        <span>{summary}{dirty && <span className="dn-chip tone-blue">Unsaved changes</span>}</span>
        <span role="status" className="dn-save-msg ok">{saved ? saved[1] : ''}</span>
        <Button disabled={!dirty || busy} onClick={onReset}>Reset</Button>
        {save}
      </div>
    </div>
  )
}

export const AllowIps = ({ value, onChange, ip }: { value: string; onChange: (v: string) => void; ip: string }) => {
  const listed = value.split(/[\s,]+/).includes(ip)
  return (
    <section className="dn-panel">
      <div className="dn-panel-head"><div><h2>Always allowed addresses</h2></div></div>
      <div className="dn-panel-body">
        <p className="dn-setting-desc" style={{ margin: '0 0 10px' }}>
          Never limited by login protection and country rules, on both tabs. One IP address or range (such as 203.0.113.0/24) per line.
        </p>
        <Input.TextArea rows={3} value={value} onChange={e => onChange(e.target.value)} aria-label="Always allowed addresses" style={{ fontFamily: 'var(--mono)' }} />
        <p className="dn-setting-desc" style={{ margin: '10px 0 0' }}>
          Your address now: <code>{ip}</code>{' '}
          {!listed && <Button size="small" onClick={() => onChange(value.trim() ? `${value.trim()}\n${ip}` : ip)}>Add it</Button>}
        </p>
      </div>
    </section>
  )
}
