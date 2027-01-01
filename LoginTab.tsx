import React, { useEffect, useRef, useState } from 'react'
import { Button, Input, InputNumber, Switch } from 'antd'
import { AllowIps, fmtNum, Kpi, SaveBar, Setting, SwitchedOff, TabLoading, TabProps, useTab } from './ui'

interface Login {
  enabled: boolean
  challenge_after: number
  block_after: number
  block_minutes: number
  block_xmlrpc: boolean
  slug: string
}
interface LoginData {
  login: Login
  forms: { key: string; label: string; on: boolean; missing: boolean; passed: number; refused: number }[]
  blocked: { id: string; name: string; minutes: number }[]
  stats: { failed: number; blocked: number; refused: number; xmlrpc: number }
  prefix: string
  address: string
  multisite: boolean
  onService: boolean
  allowIps: string[]
  ip: string
}
interface Draft { login: Login; forms: Record<string, boolean>; allowIps: string }

const toDraft = (d: LoginData): Draft => ({
  login: { ...d.login },
  forms: Object.fromEntries(d.forms.filter(f => f.key !== 'login').map(f => [f.key, f.on])),
  allowIps: d.allowIps.join('\n'),
})

export default function LoginTab(props: TabProps & { toForms: number }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [original, setOriginal] = useState<Draft | null>(null)
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(original)
  const { data, on, busy, messages, send } = useTab<LoginData>(props, 'login', dirty)
  useEffect(() => {
    if (!data) return
    setDraft(toDraft(data))
    setOriginal(toDraft(data))
  }, [data])
  // Opened for the forms: scroll to them, once the tab has its data.
  const forms = useRef<HTMLElement>(null)
  const shown = useRef(0)
  const ready = !!draft
  useEffect(() => {
    if (!ready || shown.current === props.toForms) return
    shown.current = props.toForms
    forms.current?.scrollIntoView({ block: 'start' })
  }, [ready, props.toForms])
  if (!data || !draft || !original) return <TabLoading messages={messages} />

  const { login } = draft
  const set = (change: Partial<Login>) => setDraft({ ...draft, login: { ...login, ...change } })
  const number = (key: 'challenge_after' | 'block_after' | 'block_minutes', label: string, min: number, max: number) => (
    <InputNumber aria-label={label} min={min} max={max} precision={0} value={login[key]} onChange={v => v !== null && set({ [key]: v })} style={{ width: 76 }} />
  )
  const save = () => send('save_login', {
    ...login, forms: draft.forms, allow_ips: draft.allowIps === original.allowIps ? null : draft.allowIps,
  })

  return (
    <>
      {!on && <SwitchedOff />}
      <div className="dn-tab-head">
        <div>
          <h1>Login & Forms</h1>
          <p>Stops password guessing and form spam. Works without an account.</p>
        </div>
        <span className="dn-count">last 7 days</span>
      </div>
      <div className="dn-kpis has-4">
        <Kpi label="Failed logins" value={fmtNum(data.stats.failed)} tone="warn" />
        <Kpi label="Visitors blocked" value={fmtNum(data.stats.blocked)} tone="bad" hint="after too many failures" />
        <Kpi label="Attempts refused" value={fmtNum(data.stats.refused)} tone="ok" hint="while blocked" />
        <Kpi label="XML-RPC refused" value={fmtNum(data.stats.xmlrpc)} tone="ok" hint="logins with a password" />
      </div>

      <section className="dn-panel">
        <div className="dn-panel-head"><div><h2>Login protection</h2></div></div>
        <div className="dn-settings">
          <Setting title="Limit failed logins"
            desc="Covers wp-login.php, the WooCommerce login form, XML-RPC and application passwords. Usernames are never locked, so nobody can lock you out by failing on purpose."
            control={<Switch aria-label="Limit failed logins" checked={login.enabled} onChange={enabled => set({ enabled })} />}>
            {login.enabled && (
              <div className="dn-steps">
                <span>Ask for an automatic check after {number('challenge_after', 'Failed logins before a check', 1, 50)} failed logins within 15 minutes</span>
                <span>Block after {number('block_after', 'Failed logins before a block', login.challenge_after + 1, 200)} failed logins, for {number('block_minutes', 'Minutes blocked', 1, 1440)} minutes</span>
              </div>
            )}
          </Setting>
          <Setting title="Refuse XML-RPC logins with a password"
            desc="Jetpack keeps working. The WordPress mobile app and some remote publishing tools need this off."
            control={<Switch aria-label="Refuse XML-RPC logins with a password" checked={login.block_xmlrpc} onChange={block_xmlrpc => set({ block_xmlrpc })} />} />
          <Setting title="Hidden login address"
            desc={data.multisite ? "Can't be changed on a multisite network."
              : 'Leave empty to keep the normal address. With a name here, wp-login.php and wp-admin answer "Page not found" to visitors who are not logged in. We email the new address to the site administrator.'}>
            <Input aria-label="Hidden login address" addonBefore={data.prefix} placeholder="off" disabled={data.multisite} autoComplete="off" spellCheck={false}
              value={login.slug} onChange={e => set({ slug: e.target.value })} style={{ maxWidth: 560 }} />
            {data.address && <p className="dn-setting-desc" style={{ margin: '8px 0 0' }}>Your login page: <code>{data.address}</code></p>}
            {(login.slug || data.address) && (
              <p className="dn-setting-desc" style={{ margin: '8px 0 0' }}>
                Forgot the address? Add <code>define( 'DDOSNULL_SHIELD_SHOW_LOGIN', true );</code> to wp-config.php and the normal one works again.
              </p>
            )}
          </Setting>
        </div>
      </section>

      {data.blocked.length > 0 && (
        <section className="dn-panel">
          <div className="dn-panel-head"><div><h2>Blocked from logging in right now</h2><span className="dn-count">{data.blocked.length}</span></div></div>
          <div className="dn-scroll" style={{ maxHeight: 320 }}>
            <table className="dn-table"><tbody>
              {data.blocked.map(b => (
                <tr key={b.id}>
                  <td><code>{b.name}</code></td><td>{b.minutes} min left</td>
                  <td className="num"><Button size="small" disabled={busy || dirty} title={dirty ? 'Save or reset your changes first' : undefined} onClick={() => send('unblock', { id: b.id })}>Unblock</Button></td>
                </tr>
              ))}
            </tbody></table>
          </div>
        </section>
      )}

      <section className="dn-panel" ref={forms} style={{ scrollMarginTop: 44 }}>
        <div className="dn-panel-head"><div><h2>Forms protection</h2></div></div>
        <div className="dn-panel-body dn-setting-desc" style={{ maxWidth: 760, paddingBottom: 4 }}>
          An invisible ALTCHA check against spam bots. Visitors see nothing: their browser does the work while they fill in the form. Visitors without JavaScript can't send a protected form.
        </div>
        <div className="dn-scroll">
          <table className="dn-table">
            <thead><tr><th>Form</th><th className="num">Passed</th><th className="num">Refused</th><th className="num">Protect</th></tr></thead>
            <tbody>
              {data.forms.map(f => (
                <tr key={f.key}>
                  <td><strong>{f.label}</strong>{f.missing && <span className="dn-dim"> · plugin not active</span>}{f.key === 'login' && <span className="dn-dim"> · after failed logins, see above</span>}</td>
                  <td className="num">{fmtNum(f.passed)}</td><td className="num">{fmtNum(f.refused)}</td>
                  <td className="num">
                    {f.key === 'login'
                      ? <span className={`dn-chip${login.enabled ? ' tone-ok' : ''}`}>{login.enabled ? 'on' : 'off'}</span>
                      : <Switch aria-label={`Protect: ${f.label}`} checked={!!draft.forms[f.key]} onChange={v => setDraft({ ...draft, forms: { ...draft.forms, [f.key]: v } })} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="dn-save dn-setting-desc" style={{ maxWidth: 'none' }}>
          {data.onService
            ? "The checks are made and verified by the ddosNull service. If it can't be reached, your site does it itself."
            : 'The checks are made and verified on your own site. Nothing is sent to any other service.'}
        </div>
      </section>

      <AllowIps value={draft.allowIps} ip={data.ip} onChange={allowIps => setDraft({ ...draft, allowIps })} />
      <SaveBar dirty={dirty} busy={busy} messages={messages} onReset={() => setDraft(original)}
        save={<Button type="primary" loading={busy} disabled={!dirty} onClick={save}>Save</Button>} />
    </>
  )
}
