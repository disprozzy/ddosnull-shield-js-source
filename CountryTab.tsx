import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, Dropdown, Input, Popconfirm, Segmented, Select, Switch, Tag, Tooltip } from 'antd'
import { CheckCircleOutlined, DownOutlined, MoreOutlined, SafetyOutlined, SearchOutlined, StopOutlined, UpOutlined } from '@ant-design/icons'
import { AllowIps, Choice, SaveBar, Setting, SwitchedOff, TabLoading, TabProps, useTab } from './ui'
import { CountryHit, CountryHits, Flag } from './CountryHits'

type RuleMode = 'off' | 'blocklist' | 'allowlist'
type Action = 'captcha' | '403'
interface Region { name: string; codes: string[] }
interface Rules { mode: RuleMode; soft: string[]; hard: string[]; allowed: string[]; action: Action; scope: 'site' | 'sensitive'; test: boolean }
interface CountryData {
  rules: Rules
  fromService: boolean
  serviceTest: boolean
  countries: Record<string, string>
  regions: Region[]
  mine: string
  dbMonth: string
  dbMissing: boolean
  dbError: string
  hits: CountryHit[]
  allowIps: string[]
  ip: string
}
interface Draft {
  mode: RuleMode
  blocked: Record<string, Action>
  allowed: string[]
  action: Action
  scope: 'site' | 'sensitive'
  test: boolean
  allowIps: string
}

const ACTION_NAME: Record<Action, string> = { captcha: 'check', 403: 'block' }
const ACTION_OPTIONS = [
  { label: 'Automatic check', value: 'captcha', icon: <SafetyOutlined /> },
  { label: 'Block', value: '403', icon: <StopOutlined /> },
]
const actionColor = (a: Action) => (a === '403' ? 'red' : 'orange')

const toDraft = (d: CountryData): Draft => ({
  mode: d.rules.mode,
  blocked: Object.fromEntries([...d.rules.soft.map(c => [c, 'captcha']), ...d.rules.hard.map(c => [c, '403'])]),
  allowed: [...d.rules.allowed],
  action: d.rules.action,
  scope: d.rules.scope,
  test: d.rules.test,
  allowIps: d.allowIps.join('\n'),
})
// The same whatever order the countries were chosen in.
const fingerprint = (d: Draft) => JSON.stringify({ ...d, blocked: Object.entries(d.blocked).sort(), allowed: [...d.allowed].sort() })
const plural = (n: number) => `${n} ${n === 1 ? 'country' : 'countries'}`

export default function CountryTab(props: TabProps & { dashboardUrl: string }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [original, setOriginal] = useState<Draft | null>(null)
  const [newAction, setNewAction] = useState<Action>('captcha')
  const [open, setOpen] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const dirty = !!draft && !!original && fingerprint(draft) !== fingerprint(original)
  const { data, on, busy, messages, send } = useTab<CountryData>(props, 'country', dirty)
  const refused = messages.some(m => m[0] === 'error')
  useEffect(() => {
    if (!data) return
    setOriginal(toDraft(data))
    // Rules that were not saved stay on the screen, to be corrected.
    setDraft(d => (d && refused ? { ...d, allowIps: data.allowIps.join('\n') } : toDraft(data)))
  }, [data])
  const options = useMemo(() => Object.entries(data?.countries ?? {})
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([code, name]) => ({ value: code, name: `${name} ${code}`, label: <><Flag code={code} /> {name}</> })), [data?.countries])
  if (!data || !draft || !original) return <TabLoading messages={messages} />

  const { mode, blocked, allowed } = draft
  const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change })
  const nameOf = (code: string) => data.countries[code] ?? code
  const chosen = mode === 'allowlist' ? allowed : Object.keys(blocked)
  const isChosen = (code: string) => (mode === 'allowlist' ? allowed.includes(code) : code in blocked)
  const choose = (codes: string[], yes: boolean) => {
    if (mode === 'allowlist') {
      set({ allowed: yes ? [...new Set([...allowed, ...codes])] : allowed.filter(c => !codes.includes(c)) })
      return
    }
    const next = { ...blocked }
    codes.forEach(c => { if (!yes) delete next[c]; else if (!(c in next)) next[c] = newAction })
    set({ blocked: next })
  }
  const setAction = (codes: string[], action: Action) => set({ blocked: { ...blocked, ...Object.fromEntries(codes.map(c => [c, action])) } })

  const empty = mode !== 'off' && !chosen.length
  const count = (a: Action) => Object.values(blocked).filter(x => x === a).length
  const summary = mode === 'off' ? <>Country blocking is off.</>
    : empty ? <span className="dn-bad">Select at least one country.</span>
    : mode === 'blocklist' ? <><strong>{plural(chosen.length)}</strong> <span className="dn-chip tone-warn">{count('captcha')} check</span> <span className="dn-chip tone-bad">{count('403')} block</span></>
    : <>Only <strong>{plural(allowed.length)}</strong> allowed, others: <span className={`dn-chip tone-${draft.action === '403' ? 'bad' : 'warn'}`}>{ACTION_NAME[draft.action]}</span></>

  const save = () => send('save_country', {
    mode, action: draft.action, scope: draft.scope, test: draft.test, allowed,
    soft: Object.keys(blocked).filter(c => blocked[c] === 'captcha'),
    hard: Object.keys(blocked).filter(c => blocked[c] === '403'),
    allow_ips: draft.allowIps === original.allowIps ? null : draft.allowIps,
  })
  const risky = mode === 'allowlist' && draft.action === '403' && !draft.test && dirty && !empty
  const saveButton = <Button type="primary" loading={busy} disabled={!dirty || empty} onClick={risky ? undefined : save}>Save</Button>

  const q = search.trim().toLowerCase()
  const matches = (code: string) => nameOf(code).toLowerCase().includes(q) || code.toLowerCase() === q
  const regions = data.regions.filter(r => !q || r.name.toLowerCase().includes(q) || r.codes.some(matches))

  const renderRegion = (region: Region) => {
    const picked = region.codes.filter(isChosen)
    const byCountry = !!q && !region.name.toLowerCase().includes(q)
    const isOpen = open.includes(region.name) || byCountry
    return (
      <div key={region.name} className={`dn-region${picked.length ? (mode === 'allowlist' ? ' is-allowed' : ' is-blocked') : ''}`}>
        <div className="dn-region-head">
          <Checkbox checked={picked.length === region.codes.length} indeterminate={picked.length > 0 && picked.length < region.codes.length}
            onChange={e => choose(region.codes, e.target.checked)}><strong>{region.name}</strong></Checkbox>
          <span className="dn-region-side">
            <span className={`dn-chip${picked.length ? (mode === 'allowlist' ? ' tone-ok' : ' tone-bad') : ''}`}>{picked.length}/{region.codes.length}</span>
            {mode === 'blocklist' && picked.length > 0 && (
              <Dropdown trigger={['click']} menu={{
                items: [{ key: 'captcha', label: 'Set selected to automatic check', icon: <SafetyOutlined /> }, { key: '403', label: 'Set selected to block', icon: <StopOutlined /> }],
                onClick: ({ key }) => setAction(picked, key as Action),
              }}>
                <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Actions for ${region.name}`} />
              </Dropdown>
            )}
            <Button type="text" size="small" icon={isOpen ? <UpOutlined /> : <DownOutlined />} aria-expanded={isOpen} aria-label={`Countries of ${region.name}`}
              onClick={() => setOpen(isOpen ? open.filter(n => n !== region.name) : [...open, region.name])} />
          </span>
        </div>
        {isOpen && (
          <div className="dn-region-list">
            {(byCountry ? region.codes.filter(matches) : region.codes).map(code => (
              <div key={code}>
                <Checkbox checked={isChosen(code)} onChange={e => choose([code], e.target.checked)}>
                  <Flag code={code} /> {nameOf(code)}{code === data.mine && <span className="dn-chip tone-blue" style={{ marginLeft: 6 }}>you</span>}
                </Checkbox>
                {mode === 'blocklist' && code in blocked && (
                  <Tooltip title="Click to switch between check and block">
                    <button type="button" className={`dn-chip dn-chip-button tone-${blocked[code] === '403' ? 'bad' : 'warn'}`} aria-label={`${nameOf(code)}: ${ACTION_NAME[blocked[code]]}. Switch`}
                      onClick={() => setAction([code], blocked[code] === '403' ? 'captcha' : '403')}>{ACTION_NAME[blocked[code]]}</button>
                  </Tooltip>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {!on && <SwitchedOff />}
      <div className="dn-tab-head">
        <div>
          <h1>Country Blocking</h1>
          <p>Check or block visitors by country, on the whole site or only where it matters. Works without an account.</p>
        </div>
      </div>

      {data.fromService && (
        <Alert type="info" showIcon message={data.serviceTest ? "The country rules from your ddosNull dashboard are being tested" : "The country rules from your ddosNull dashboard are in use"}
          description={`${data.serviceTest ? "Nobody is stopped: who would have been is counted below. " : ""}The rules on this page only apply once country blocking is off there.`}
          action={<Button href={props.dashboardUrl} target="_blank" rel="noopener noreferrer">Open them</Button>} />
      )}
      {data.dbMissing && (
        <Alert type="error" showIcon message="The country database is not here yet"
          description={`Only visitors who come through Cloudflare have a known country; everyone else is let through. We try again every hour. ${data.dbError}`} />
      )}

      <section className="dn-panel">
        <div className="dn-panel-body dn-stack">
          <div className="dn-scroll">
            <Segmented value={mode} onChange={v => set({ mode: v as RuleMode })} options={[
              { label: 'Off', value: 'off' },
              { label: 'Block selected', value: 'blocklist', icon: <StopOutlined /> },
              { label: 'Allow only selected', value: 'allowlist', icon: <CheckCircleOutlined /> },
            ]} />
          </div>
          <span className="dn-setting-desc" style={{ maxWidth: 'none' }}>
            {mode === 'blocklist' && 'Visitors from the selected countries must pass an automatic check, or are blocked. Everyone else is unaffected. '}
            {mode === 'allowlist' && 'Visitors from the selected countries get through freely. Everyone else gets the action below. '}
            {mode === 'off' ? 'Visitors from every country are treated the same.' : 'Always let through: real Google, Bing, Yandex, Baidu and Apple crawlers, payment notifications to WooCommerce, whitelisted visitors, and visitors whose country is not known.'}
          </span>
          {mode !== 'off' && (
            <>
              <div className="dn-inline">
                <span>{mode === 'blocklist' ? 'Newly selected countries get:' : 'All other countries get:'}</span>
                <Segmented options={ACTION_OPTIONS} value={mode === 'blocklist' ? newAction : draft.action}
                  onChange={v => (mode === 'blocklist' ? setNewAction(v as Action) : set({ action: v as Action }))} />
              </div>
              <Select mode="multiple" allowClear showSearch value={chosen} options={options} optionFilterProp="name" maxTagCount={40}
                aria-label="Selected countries" style={{ width: '100%' }} placeholder={mode === 'allowlist' ? 'Add allowed countries…' : 'Add countries to block…'}
                onSelect={(c: string) => choose([c], true)} onDeselect={(c: string) => choose([c], false)}
                onClear={() => set(mode === 'allowlist' ? { allowed: [] } : { blocked: {} })}
                tagRender={({ value, label, closable, onClose }) => {
                  const code = String(value ?? '')
                  if (!(code in data.countries)) return <Tag>{label}</Tag> // "+ 12 …"
                  return (
                    <Tag color={mode === 'allowlist' ? 'green' : actionColor(blocked[code])} closable={closable} onClose={onClose}
                      onMouseDown={e => { e.preventDefault(); e.stopPropagation() }} style={{ margin: 2 }}>
                      <Flag code={code} /> {nameOf(code)}
                    </Tag>
                  )
                }} />
            </>
          )}
        </div>
      </section>

      {mode !== 'off' && (
        <>
          <section className="dn-panel">
            <div className="dn-panel-head">
              <div><h2>Countries</h2><span className="dn-count">{chosen.length}</span></div>
              <div className="dn-inline">
                <Input prefix={<SearchOutlined />} placeholder="Find a country or region" aria-label="Find a country or region" allowClear value={search} onChange={e => setSearch(e.target.value)} style={{ width: 230 }} />
                <Button onClick={() => setOpen(open.length ? [] : data.regions.map(r => r.name))}>{open.length ? 'Collapse all' : 'Expand all'}</Button>
              </div>
            </div>
            <div className="dn-panel-body">
              {regions.length ? <div className="dn-regions">{regions.map(renderRegion)}</div> : <div className="dn-empty">No matching countries</div>}
            </div>
          </section>

          <section className="dn-panel">
            <div className="dn-settings">
              <Setting title="Test mode"
                desc={draft.test ? 'On: everyone gets through, and the visitors who would have been stopped are counted below and in the Bot Report.' : 'Off: the rules are live.'}
                control={<Switch aria-label="Test mode" checked={draft.test} onChange={test => set({ test })} />} />
              <Setting title="Where the rules apply">
                <Choice value={draft.scope} onChange={scope => set({ scope })} options={[
                  { value: 'site', name: 'Whole site' },
                  { value: 'sensitive', name: 'Only login, account, comment and checkout pages', desc: 'Everyone can look around; logging in, commenting and paying are limited.' },
                ]} />
              </Setting>
            </div>
          </section>
        </>
      )}

      <CountryHits hits={data.hits} title="What the rules did" note="last 7 days" />
      <AllowIps value={draft.allowIps} ip={data.ip} onChange={allowIps => set({ allowIps })} />
      <p className="dn-setting-desc" style={{ margin: 0 }}>
        {data.mine ? <>You are visiting from <Flag code={data.mine} /> <span>{nameOf(data.mine)}</span>. </> : 'Your own country is not known yet: the country database is downloaded when you save a rule. '}
        <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer">IP Geolocation by DB-IP</a>
        {data.dbMonth && `, database of ${data.dbMonth}. Downloaded once a month while a rule is on.`}
      </p>

      <SaveBar dirty={dirty} busy={busy} messages={messages} summary={summary} onReset={() => setDraft(original)}
        save={risky ? (
          <Popconfirm title="Block all other countries?" placement="topRight" okText="Save" okButtonProps={{ danger: true }} onConfirm={save}
            description={`Every visitor from outside ${plural(allowed.length)} will be blocked, with no way to get through.`}>{saveButton}</Popconfirm>
        ) : saveButton} />
    </>
  )
}
