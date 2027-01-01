import React, { useState } from 'react'
import { Alert, Button } from 'antd'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartTooltip, XAxis, YAxis } from 'recharts'
import { fmtNum, Kpi, Messages, Mode, SwitchedOff, TabLoading, TabProps, useTab } from './ui'
import { CountryHits, CountryHit } from './CountryHits'

interface Counts { hits: number; seconds: number; stopped: number }
interface Group extends Counts { key: string; label: string; names: (Counts & { name: string })[] }
interface ReportData {
  days: number
  since: number
  groups: Group[]
  daily: ({ day: string } & Record<string, number | string>)[]
  logins: { daily: ({ day: string } & Record<string, number | string>)[]; who: { key: string; label: string; page: number; xmlrpc: number; stopped: number }[] }
  countries: CountryHit[]
}

// One color per group, checked for color blindness on both backgrounds.
const COLORS: Record<Mode, Record<string, string>> = {
  light: { people: '#257de0', search: '#f47230', ai: '#00b894', other: '#f2a600', fake: '#008a17' },
  dark: { people: '#338ced', search: '#e76624', ai: '#00a888', other: '#d28e05', fake: '#0aac23' },
}

const LOGINS = [{ key: 'page', name: 'Login page' }, { key: 'xmlrpc', name: 'XML-RPC' }]
const LOGIN_COLORS: Record<Mode, Record<string, string>> = { light: { page: '#ee7fac', xmlrpc: '#8c8b87' }, dark: { page: '#e24d8b', xmlrpc: '#6b6a66' } }

const PERIODS = [{ days: 1, name: 'Today' }, { days: 7, name: '7 days' }, { days: 30, name: '30 days' }]
const NAMES_SHOWN = 5

const seconds = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} h` : s >= 60 ? `${(s / 60).toFixed(1)} min` : `${Math.round(s)} s`)
const share = (part: number, all: number) => (all > 0 ? `${Math.round((100 * part) / all)}%` : '–')
// The days are UTC dates.
const dayName = (day: string, long = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString([], { timeZone: 'UTC', day: 'numeric', month: 'short', ...(long ? { weekday: 'short' } : {}) })

export default function ReportTab(props: TabProps & { connected: boolean; onConnect: () => void }) {
  const [days, setDays] = useState(7)
  const [all, setAll] = useState<string[]>([])
  const { data, on, busy, messages } = useTab<ReportData>(props, 'report', false, { days })
  if (!data) return <TabLoading messages={messages} />

  const colors = COLORS[props.mode]
  const sum = (key: keyof Counts) => data.groups.reduce((n, g) => n + g[key], 0)
  const total = sum('hits')
  const time = sum('seconds')
  const people = data.groups.find(g => g.key === 'people')
  const shown = data.groups.filter(g => g.hits > 0)
  const logins = LOGINS.map(k => ({ ...k, total: data.logins.who.reduce((n, w) => n + w[k.key as 'page' | 'xmlrpc'], 0), color: LOGIN_COLORS[props.mode][k.key] })).filter(k => k.total > 0)

  return (
    <>
      {!on && <SwitchedOff />}
      <Messages messages={messages} />
      <div className="dn-tab-head">
        <div>
          <h1>Bot Report</h1>
          <p>Who visits your site, and how much of your server's time they take. Made on your own server, no account needed.</p>
        </div>
        <div className="dn-range" role="group" aria-label="Period">
          {PERIODS.map(p => <button key={p.days} type="button" className={days === p.days ? 'on' : ''} disabled={busy && days === p.days} onClick={() => setDays(p.days)}>{p.name}</button>)}
        </div>
      </div>

      {!total ? (
        <section className="dn-panel"><div className="dn-empty">Nothing has been counted yet. The first numbers appear within about 10 minutes of the first visits.</div></section>
      ) : (
        <>
          <div className="dn-kpis has-4">
            <Kpi label="Requests" value={fmtNum(total)} hint="that reached WordPress" />
            <Kpi label="From bots" value={share(total - (people?.hits ?? 0), total)} tone="warn" hint="known bots, scripts, fake search engines" />
            <Kpi label="Server time" value={share(time - (people?.seconds ?? 0), time)} tone="warn" hint="of the page time went to them" />
            <Kpi label="Stopped" value={fmtNum(sum('stopped'))} tone="ok" hint="blocked or asked for a check" />
          </div>

          {data.days > 1 && (
            <section className="dn-panel">
              <div className="dn-panel-head">
                <div><h2>Requests per day</h2></div>
                <span className="dn-legend dn-legend-wrap">{shown.map(g => <span key={g.key}><i style={{ background: colors[g.key], height: 10 }} />{g.label}</span>)}</span>
              </div>
              <div className="dn-graph" style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily} margin={{ top: 10, right: 20, left: 4, bottom: 4 }} maxBarSize={44}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickFormatter={d => dayName(d)} tickLine={false} axisLine={{ stroke: 'var(--line2)' }} fontSize={11} minTickGap={24} />
                    <YAxis tickFormatter={v => fmtNum(v)} tickLine={false} axisLine={false} fontSize={11} width={56} allowDecimals={false} />
                    <RechartTooltip cursor={{ fill: 'var(--line)' }} labelFormatter={d => dayName(String(d), true)} formatter={(v: any, name: any) => [fmtNum(v), name]} />
                    {shown.map(g => <Bar key={g.key} dataKey={g.key} name={g.label} stackId="day" fill={colors[g.key]} stroke="var(--panel)" strokeWidth={1} isAnimationActive={false} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="dn-panel">
            <div className="dn-panel-head"><div><h2>Who visited</h2></div></div>
            <div className="dn-scroll">
              <table className="dn-table">
                <thead><tr><th>Visitor</th><th className="num">Requests</th><th className="num">Share</th><th className="num">Server time</th><th className="num">Stopped</th></tr></thead>
                <tbody>
                  {shown.map(g => {
                    const names = all.includes(g.key) ? g.names : g.names.slice(0, NAMES_SHOWN)
                    return (
                      <React.Fragment key={g.key}>
                        <tr className="is-group">
                          <td><i className="dn-key" style={{ background: colors[g.key] }} />{g.label}</td>
                          <td className="num">{fmtNum(g.hits)}</td><td className="num">{share(g.hits, total)}</td><td className="num">{seconds(g.seconds)}</td><td className="num">{fmtNum(g.stopped)}</td>
                        </tr>
                        {names.map(n => (
                          <tr key={n.name}>
                            <td className="is-name">{n.name}</td>
                            <td className="num">{fmtNum(n.hits)}</td><td className="num">{share(n.hits, total)}</td><td className="num">{seconds(n.seconds)}</td><td className="num">{fmtNum(n.stopped)}</td>
                          </tr>
                        ))}
                        {g.names.length > names.length && (
                          <tr><td colSpan={5} className="is-name"><Button size="small" type="link" style={{ padding: 0 }} onClick={() => setAll([...all, g.key])}>Show {g.names.length - names.length} more</Button></td></tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="dn-panel">
            <div className="dn-panel-head">
              <div><h2>Login attempts</h2></div>
              <span className="dn-legend dn-legend-wrap">{logins.map(k => <span key={k.key}><i style={{ background: k.color, height: 10 }} />{k.name} {fmtNum(k.total)}</span>)}</span>
            </div>
            {!logins.length ? <div className="dn-empty">No login attempts in this period.</div> : (
              <>
                {data.days > 1 && (
                  <div className="dn-graph" style={{ height: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.logins.daily} margin={{ top: 10, right: 20, left: 4, bottom: 4 }} maxBarSize={44}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="day" tickFormatter={d => dayName(d)} tickLine={false} axisLine={{ stroke: 'var(--line2)' }} fontSize={11} minTickGap={24} />
                        <YAxis tickFormatter={v => fmtNum(v)} tickLine={false} axisLine={false} fontSize={11} width={56} allowDecimals={false} />
                        <RechartTooltip cursor={{ fill: 'var(--line)' }} labelFormatter={d => dayName(String(d), true)} formatter={(v: any, name: any) => [fmtNum(v), name]} />
                        {logins.map(k => <Bar key={k.key} dataKey={k.key} name={k.name} stackId="day" fill={k.color} stroke="var(--panel)" strokeWidth={1} isAnimationActive={false} />)}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="dn-scroll">
                  <table className="dn-table">
                    <thead><tr><th>Sent by</th><th className="num">Login page</th><th className="num">XML-RPC</th><th className="num">Stopped</th></tr></thead>
                    <tbody>{data.logins.who.map(w => (
                      <tr key={w.key}><td>{w.label}</td><td className="num">{fmtNum(w.page)}</td><td className="num">{fmtNum(w.xmlrpc)}</td><td className="num">{fmtNum(w.stopped)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <CountryHits hits={data.countries} title="Country rules" />

      {!props.connected && total > 0 && (
        <Alert type="info" showIcon message={<strong>Stop the bad ones automatically</strong>}
          description="Connect this site to a free ddosNull account: fake search engines, scrapers and bot networks are found in your traffic and blocked or asked for a check, including the ones that look like people."
          action={<Button type="primary" onClick={props.onConnect}>Connect</Button>} />
      )}

      <section className="dn-panel">
        <div className="dn-panel-head"><div><h2>About these numbers</h2></div></div>
        <div className="dn-panel-body">
          <ul className="dn-notes">
            <li>Only requests that reached WordPress are counted. Pages served by a cache or CDN, images and other files are not, so the real number of visits is higher.</li>
            <li>"Look like people" means that the visitor uses a normal browser name. Bots can do that too, so some of them are in this group.</li>
            <li>Login attempts are logins sent to the WordPress login page and XML-RPC, successful ones too. They are already included in the other numbers, under who sent them. Password guessing often uses a normal browser name, and XML-RPC is also used by the WordPress app and services like Jetpack.</li>
            <li>A fake search engine calls itself Googlebot, Bingbot, YandexBot, Baiduspider or Applebot, but its address does not belong to that company.</li>
            <li>The report is kept for 30 days. Days start at midnight UTC.{data.since > 0 && ` Counting since ${new Date(data.since * 1000).toLocaleDateString()}.`}</li>
          </ul>
        </div>
      </section>
    </>
  )
}
