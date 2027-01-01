import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { PlanLimitText } from '../components/instances/PlanLimitText'
import { Alert, Button, Input, Skeleton, Space, Switch, Tooltip } from 'antd'
import {
  ApartmentOutlined,
  CloudDownloadOutlined,
  CloudServerOutlined,
  CreditCardOutlined,
  DashboardOutlined,
  DownOutlined,
  ExclamationCircleOutlined,
  ExportOutlined,
  FieldTimeOutlined,
  FlagOutlined,
  GlobalOutlined,
  HistoryOutlined,
  LockOutlined,
  PauseCircleOutlined,
  PoweroffOutlined,
  ReloadOutlined,
  RobotOutlined,
  SafetyOutlined,
  StopOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  UserDeleteOutlined,
} from '@ant-design/icons'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PALETTE } from '../v2/color-mode'
import { ShieldRadar } from '../v2/ShieldRadar'
import ReportTab from './ReportTab'
import LoginTab from './LoginTab'
import CountryTab from './CountryTab'
import FreePanel from './FreePanel'
import { ConnectBenefits, sampleData, SamplePreview } from './ConnectPreview'
import { Choice, fmtNum, Kpi, Mode, ThemeToggle } from './ui'
import { displayLoad, SharedHostInfo, rtTriggerText, type RtTrigger } from '../components/instances/SharedHostBadge'

interface TsAdminData {
  instanceId: string
  wpApiToken: string
  wpHost: string
  ajaxUrl: string
  nonce: string
  apiBase: string
  iconUrl: string
  username: string
  wpCronDisabled: boolean
  isLite: boolean
  proInstalled: boolean
  proActivateUrl: string
  optimizeStatus?: 'off' | 'ok' | 'pending' | 'failed'
  settings: {
    enabled: string
    challengeType: string
    recaptchaSiteKey: string
    recaptchaSecret: string
    cookieSalt: string
    ddosMode: string
    disableAllBlocks: string
    optimizeMode: string
  }
}

interface RecentJob {
  id: number
  created_at: string
  total_ips_blocked: number
  dynamic_ips_count: number
  dynamic_networks_count: number
  suspicious_network_ips: number
  suspicious_networks_count: number
  automated: boolean
  current_load: number
  rt_trigger?: RtTrigger | null
  ddos_mode: boolean
  aws_ips_blocked?: number
  fake_uas_blocked?: number
}

export interface InstanceData {
  instance: {
    id: string
    name: string
    automatic_scans_enabled: boolean
    ddos_mode: boolean
    ddos_mode_enabled_by: string | null
    auto_ddos_enabled_at: string | null
    auto_ddos_timeout: number
    auto_ddos_current_timeout: number
    ddos_checkout_triggered: boolean
    checkout_protected: boolean
    block_dynamic_networks: boolean
    block_dynamic_networks_global: boolean
    use_403_blocks: boolean
    auto_block_suspicious_networks: boolean
    disable_all_blocks: boolean
    ai_paused?: boolean
    shared_lists_updated_at?: string | null
    block_aws_ips: boolean
    network_intel_enabled?: boolean
    shared_host?: boolean
    shared_host_provider?: string | null
    cpu_cores?: number | null
  }
  has_stats: boolean
  high_load_text?: string
  loads?: { l1: number; l5: number; l15: number }
  banned_stats?: {
    total: number
    last_month: number
    last_two_weeks: number
    blacklist_instance: number
    blacklist_global: number
    networks_count: number
    checkout_total?: number
    checkout_attempts?: number
    ua_blacklisted?: number
    ua_whitelisted?: number
    ip_whitelisted?: number
    cloud_ips_total?: number
    fake_uas_total?: number
    network_total?: number
    attack_ips_total?: number
    network_shared?: number
  }
  recent_jobs?: RecentJob[]
  challenges_24h?: { total: number; unique_ips: number; source?: 'plugin' | 'widget' }
  usage?: { used: number; limit: number; plan_name: string; plan_slug: string } | null
  graph_data?: { date: string; load: number; rpm: number; rt?: number | null }[]
  scan_markers?: { date: string; blocked: number; ddos_mode?: boolean }[]
  ddos_scan_info?: { warnings: string[] } | null
}

type Inst = InstanceData['instance']

// ── Mode icons ────────────────────────────────────────────────────────────────

const modeIconDefs = (inst: Inst) => {
  const defs = [
    { key: 'scan',     icon: <SyncOutlined />,        title: 'Automatic scans',                       active: inst.automatic_scans_enabled,        color: '#1677ff', size: 17 },
    { key: 'ddos',     icon: <SafetyOutlined />,      title: inst.ddos_checkout_triggered ? 'DDoS mode (checkout attack)' : inst.auto_ddos_enabled_at ? 'DDoS auto mode' : 'DDoS mode', active: inst.ddos_mode, color: inst.ddos_checkout_triggered ? '#fa8c16' : inst.auto_ddos_enabled_at ? '#52c41a' : '#69c0ff', size: 20 },
    { key: 'checkout', icon: <CreditCardOutlined />,  title: 'Checkout protected',                    active: inst.checkout_protected,             color: '#4096ff', size: 17 },
    { key: 'dyn',      icon: <ApartmentOutlined />,   title: inst.block_dynamic_networks_global ? 'Block dynamic networks (incl. global)' : 'Block dynamic networks', active: inst.block_dynamic_networks, color: inst.block_dynamic_networks_global ? '#006d75' : '#13c2c2', size: 17 },
    { key: '403',      icon: <StopOutlined />,        title: 'Hard block (403) for dynamic networks', active: inst.use_403_blocks,                 color: '#f5a48b', size: 17 },
    { key: 'susp',     icon: <ThunderboltOutlined />, title: 'Auto-block suspicious networks',        active: inst.auto_block_suspicious_networks, color: '#b37feb', size: 17 },
    { key: 'intel',    icon: <GlobalOutlined />,      title: 'Network threat intel',                  active: !!inst.network_intel_enabled,        color: '#2f54eb', size: 17 },
    { key: 'pause',    icon: <PauseCircleOutlined />, title: 'Dry run: visitors are not challenged',  active: inst.disable_all_blocks,             color: '#ffa940', size: 17 },
  ]
  return [...defs.filter(d => d.active), ...defs.filter(d => !d.active)]
}

const ModeIcons = ({ inst }: { inst: Inst }) => (
  <span className="dn-modes">
    {modeIconDefs(inst).map(m => (
      <Tooltip key={m.key} title={`${m.title}: ${m.active ? 'on' : 'off'}`}>
        <span className="dn-mode" style={{ color: m.active ? m.color : 'var(--dim)', opacity: m.active ? 1 : 0.35, fontSize: m.size }}>{m.icon}</span>
      </Tooltip>
    ))}
  </span>
)

// ── Load / traffic graph ──────────────────────────────────────────────────────

const RANGE_OPTIONS = ['2h', '6h', '1d', '3d', '1w']

interface GraphProps {
  data: { date: string; load: number; rpm: number; rt?: number | null }[]
  markers: { date: string; blocked: number; ddos_mode?: boolean }[]
  instanceId: string
  apiBase: string
  wpApiToken: string
  mode: Mode
  loads?: { l1: number; l5: number; l15: number }
  // Shared hosting: the load is the whole machine's (per CPU when known, never
  // high) and the site's response time is drawn instead.
  host?: SharedHostInfo
}

function TrafficGraph({ data, markers, instanceId, apiBase, wpApiToken, mode, loads, host }: GraphProps) {
  const [range, setRange] = useState('2h')
  const [graphData, setGraphData] = useState(data)
  const [scanMarkers, setScanMarkers] = useState(markers)
  const [loading, setLoading] = useState(false)
  const p = PALETTE[mode]

  useEffect(() => {
    if (range === '2h') {
      setGraphData(data)
      setScanMarkers(markers)
    }
  }, [data, markers])

  const handleRange = useCallback(
    async (r: string) => {
      setRange(r)
      if (r === '2h') {
        setGraphData(data)
        setScanMarkers(markers)
        return
      }
      setLoading(true)
      try {
        const res = await fetch(`${apiBase}/api/wp/instance/${instanceId}/graph_data/?range=${r}`, {
          headers: { 'X-WP-Token': wpApiToken },
        })
        if (res.ok) {
          const json = await res.json()
          setGraphData(json.graph_data || [])
          setScanMarkers(json.scan_markers || [])
        }
      } finally {
        setLoading(false)
      }
    },
    [instanceId, data, markers, apiBase, wpApiToken]
  )

  const shared = !!host?.shared_host
  const perCpu = shared && !!host?.cpu_cores
  const processed = useMemo(() => graphData.map(d => ({
    ...d,
    load: perCpu ? Math.round((d.load / (host!.cpu_cores as number)) * 100) / 100 : d.load,
    rt: d.rt ?? null,
    ts: new Date(d.date).getTime(),
  })), [graphData, perCpu, host?.cpu_cores])
  // Response time replaces load on shared hosts and is drawn next to it elsewhere.
  const hasRt = processed.some(x => x.rt !== null)
  const showRt = shared && hasRt
  const extraRt = !shared && hasRt
  const processedMarkers = useMemo(() => scanMarkers.map(m => ({ ...m, ts: new Date(m.date).getTime() })), [scanMarkers])

  // Recharts' "nice" tick math fails when a domain collapses to one point
  // (one sample, or a perfectly flat line), so degenerate ranges get padded.
  const padRange = (min: number, max: number, pad: number): [number, number] => (min === max ? [min - pad, max + pad] : [min, max])
  const domain = (key: 'ts' | 'rpm' | 'load' | 'rt', pad: number): [number, number] => {
    const v = processed.map(x => x[key]).filter((x): x is number => x !== null)
    if (v.length === 0) return [0, 1]
    return padRange(Math.min(...v), Math.max(...v), pad)
  }
  const xDomain = useMemo(() => domain('ts', 60_000), [processed])
  const rpmDomain = useMemo(() => domain('rpm', 1), [processed])
  const loadDomain = useMemo(() => domain('load', 1), [processed])
  const rtDomain = useMemo(() => domain('rt', 100), [processed])
  // WordPress sites don't report request counts yet, so the RPM series is all zeros there.
  const hasRpm = useMemo(() => processed.some(x => x.rpm > 0), [processed])

  const fmt = (ts: number) =>
    range === '1d' || range === '3d' || range === '1w'
      ? new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <section className="dn-panel">
      <div className="dn-panel-head">
        <div>
          <h2>{showRt ? (hasRpm ? 'Traffic vs response time' : 'Response time') : extraRt ? (hasRpm ? 'Traffic, load & response time' : 'Load & response time') : hasRpm ? 'Traffic vs load' : 'Server load'}</h2>
          <span className="dn-legend">
            {hasRpm && <span><i style={{ background: p.blue }} />Requests/min</span>}
            {(showRt || extraRt) && <span><i style={{ background: '#9254de' }} />Response time p95</span>}
            {!showRt && <span><i style={{ background: p.warn }} />{perCpu ? '1 min load per CPU' : '1 min load'}</span>}
            <span><i style={{ background: p.bad }} />Scan</span>
          </span>
        </div>
        {loads && (
          <Tooltip title={shared
            ? `Load average over 1, 5 and 15 minutes of the whole shared server${perCpu ? `, per CPU (${host!.cpu_cores} CPUs)` : ''}. Other sites on the same machine add to it, so it is never shown as high.`
            : 'Server load average over 1, 5 and 15 minutes'}>
            <span className={`dn-loadline${!shared && loads.l1 > 4 ? ' is-high' : ''}`}>
              {perCpu ? 'Load/CPU' : 'Load'} <b>{(displayLoad(loads.l1, host ?? {}).value as number).toFixed(2)}</b> · {(displayLoad(loads.l5, host ?? {}).value as number).toFixed(2)} · {(displayLoad(loads.l15, host ?? {}).value as number).toFixed(2)}
            </span>
          </Tooltip>
        )}
        <div className="dn-range" role="group" aria-label="Time range">
          {RANGE_OPTIONS.map(r => (
            <button key={r} type="button" className={range === r ? 'on' : ''} onClick={() => handleRange(r)}>{r}</button>
          ))}
        </div>
      </div>
      <div className="dn-graph">
        {loading ? (
          <div style={{ padding: '0 22px' }}><Skeleton active paragraph={{ rows: 6 }} /></div>
        ) : processed.length < 2 ? (
          <div className="dn-graph-empty">Not enough data yet. Check back in a few minutes.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={processed} margin={{ top: 18, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="ts" type="number" domain={xDomain} tickFormatter={fmt} tick={{ fontSize: 11 }} minTickGap={40} stroke={p.line} />
              <YAxis yAxisId="left" domain={rpmDomain} tick={{ fontSize: 11 }} width={hasRpm ? 44 : 0} hide={!hasRpm} stroke={p.line} />
              {showRt ? (
                <YAxis yAxisId="right" orientation={hasRpm ? "right" : "left"} domain={rtDomain} tick={{ fontSize: 11 }} width={48} stroke={p.line}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`)} />
              ) : (
                <YAxis yAxisId="right" orientation={hasRpm ? "right" : "left"} domain={loadDomain} tick={{ fontSize: 11 }} width={40} stroke={p.line} />
              )}
              <RechartTooltip labelFormatter={(v: number) => new Date(v).toLocaleString()} />
              {hasRpm && <Line yAxisId="left" type="monotone" dataKey="rpm" stroke={p.blue} dot={false} strokeWidth={2} name="Requests/min" isAnimationActive={false} />}
              {showRt
                ? <Line yAxisId="right" type="monotone" dataKey="rt" stroke="#9254de" dot={false} strokeWidth={2} connectNulls name="Response time p95 (ms)" isAnimationActive={false} />
                : <Line yAxisId="right" type="monotone" dataKey="load" stroke={p.warn} dot={false} strokeWidth={2} name={perCpu ? '1 min load per CPU' : '1 min load'} isAnimationActive={false} />}
              {extraRt && (
                <>
                  <YAxis yAxisId="rt" orientation="right" domain={rtDomain} tick={{ fontSize: 11 }} width={48} stroke={p.line}
                    tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`)} />
                  <Line yAxisId="rt" type="monotone" dataKey="rt" stroke="#9254de" dot={false} strokeWidth={2} connectNulls name="Response time p95 (ms)" isAnimationActive={false} />
                </>
              )}
              {processedMarkers.map((m, i) => (
                <ReferenceLine
                  key={i}
                  x={m.ts}
                  yAxisId={hasRpm ? "left" : "right"}
                  stroke={p.bad}
                  strokeDasharray="3 3"
                  label={({ viewBox }: any) => (
                    <g>
                      <text x={viewBox.x + 4} y={viewBox.y + 12} fill={p.bad} fontSize={11} fontWeight={600}>{m.blocked} IPs</text>
                      {m.ddos_mode && <text x={viewBox.x + 4} y={viewBox.y + 24} fill={p.warn} fontSize={10} fontWeight={600}>DDoS</text>}
                    </g>
                  )}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  )
}

// ── Threats blocked (banned IPs + stats, combined) ────────────────────────────

const THREATS_OPEN_KEY = 'ddosnull-threats-open'

function ThreatsPanel({ data, loading, sample }: { data: InstanceData | null; loading: boolean; sample?: boolean }) {
  const s = data?.banned_stats
  const inst = data?.instance
  const scanBans = s ? Math.max(0, s.total - (s.checkout_total ?? 0)) : 0
  const blacklisted = s ? (s.blacklist_instance ?? 0) + (s.blacklist_global ?? 0) : 0
  const cloud = s && inst?.block_aws_ips ? s.cloud_ips_total ?? 0 : 0
  const fake = s?.fake_uas_total ?? 0
  const intelOn = !!inst?.network_intel_enabled
  const netIntel = intelOn ? s?.network_total ?? 0 : 0
  const attackIps = s?.attack_ips_total ?? 0
  const allTime = s ? s.total + blacklisted + cloud + fake + netIntel + attackIps : null

  // Blocked across the ddosNull network: shared lists this site benefits from.
  const networkIps = netIntel + cloud + fake + attackIps
  const sharedNetworks = inst?.block_dynamic_networks && inst?.block_dynamic_networks_global ? s?.networks_count ?? 0 : 0

  const rows = [
    { key: 'scan', icon: <RobotOutlined />, name: 'Detected by traffic scans', help: 'IPs the ddosNull analysis flagged in this site\'s own traffic.', value: scanBans, tone: 'var(--blue)', on: true },
    { key: 'intel', icon: <GlobalOutlined />, name: 'Network threat intel', help: 'IPs banned on several ddosNull-protected servers, challenged here before they reach your site.', value: s?.network_total ?? 0, tone: '#2f54eb', on: intelOn },
    { key: 'attack', icon: <ThunderboltOutlined />, name: 'Attack IPs from other servers', help: 'IPs challenged during attacks on other ddosNull-protected servers in the last 7 days. Their visitor check here gets a harder proof-of-work.', value: attackIps, tone: '#fa541c', on: true },
    { key: 'net', icon: <ApartmentOutlined />, name: 'Bot networks', unit: 'networks', help: 'IP ranges with concentrated bot-like activity, blocked as a whole.', value: s?.networks_count ?? 0, tone: '#13c2c2', on: !!inst?.block_dynamic_networks },
    { key: 'cloud', icon: <CloudServerOutlined />, name: 'Cloud provider IPs', help: 'Traffic from cloud hosting ranges, which real visitors rarely use.', value: s?.cloud_ips_total ?? 0, tone: '#b37feb', on: !!inst?.block_aws_ips },
    { key: 'fake', icon: <UserDeleteOutlined />, name: 'Fake search-engine bots', help: 'IPs detected pretending to be Googlebot or other trusted crawlers, across the ddosNull network.', value: fake, tone: 'var(--bad)', on: true },
    { key: 'checkout', icon: <CreditCardOutlined />, name: 'Checkout fraud', help: 'IPs detected testing cards or flooding the checkout.', value: s?.checkout_total ?? 0, tone: 'var(--warn)', on: true },
    { key: 'list', icon: <StopOutlined />, name: 'Blacklisted IPs', help: 'IPs on your manual blacklist plus the ddosNull global blacklist.', value: blacklisted, tone: 'var(--dim)', on: true },
  ]
  // Plan limit reached: lists from other servers stay on, but stop updating.
  const listsFrom = inst?.ai_paused && inst?.shared_lists_updated_at ? new Date(inst.shared_lists_updated_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null
  const frozenNote: Record<string, string> = !listsFrom ? {} : {
    ...(intelOn ? { intel: `Still blocking, but not updated since ${listsFrom}: plan limit reached.` } : {}),
    ...(sharedNetworks ? { net: `Networks found on other servers still block, but are not updated since ${listsFrom}: plan limit reached. Networks found by this site's own scans are still added.` } : {}),
    attack: `Not updated since ${listsFrom}: plan limit reached. IPs leave this list after 7 days, and no new ones are added.`,
    ...(inst?.block_aws_ips ? { cloud: `IPs found on other servers are still blocked, but not updated since ${listsFrom}: plan limit reached. IPs found by this site's own scans are still added.` } : {}),
    fake: `The count from other servers is not updated since ${listsFrom}: plan limit reached. Fake bots found by this site's own scans are still blocked and added.`,
  }
  // Log scale: shared lists (cloud ranges) are orders of magnitude larger than
  // this site's own catches, and a linear bar would hide the small ones.
  const max = Math.max(1, ...rows.map(r => (r.on ? r.value : 0)))
  const barPct = (v: number) => (v <= 0 ? 0 : Math.max(3, (Math.log10(v + 1) / Math.log10(max + 1)) * 100))

  // Collapsible; the choice is remembered in this browser. Open by default.
  const [savedOpen, setOpen] = useState(() => {
    try { return localStorage.getItem(THREATS_OPEN_KEY) !== '0' } catch { return true }
  })
  // Opens on every visit while the plan limit is reached, to show what stopped
  // updating. Closing it then lasts until the page is left and isn't remembered.
  const limited = !!inst?.ai_paused
  const [closedNow, setClosedNow] = useState(false)
  const open = sample || (limited ? !closedNow : savedOpen)
  const toggle = () => limited ? setClosedNow(c => !c) : setOpen(o => {
    try { localStorage.setItem(THREATS_OPEN_KEY, o ? '0' : '1') } catch { /* storage blocked */ }
    return !o
  })

  return (
    <section className={`dn-panel${open ? '' : ' is-collapsed'}`}>
      <button type="button" className="dn-panel-head dn-collapse-head" onClick={toggle}
        aria-expanded={open} aria-controls="dn-threats-body">
        <div>
          <h2>Threats blocked</h2>
          {s && <span className="dn-count">{fmtNum(s.total)} detected on this site</span>}
          {!open && allTime !== null && <span className="dn-count">{fmtNum(allTime)} on the block list</span>}
        </div>
        <span className="dn-collapse-toggle">{open ? 'Hide' : 'Show'} <DownOutlined className="dn-chevron" /></span>
      </button>
      {!open ? null : loading && !s ? (
        <div className="dn-panel-body"><Skeleton active paragraph={{ rows: 4 }} /></div>
      ) : (
        <>
          <div className="dn-threat-grid" id="dn-threats-body">
            <div className="dn-threat-main">
              <div>
                <span className="dn-label">On this site's block list</span>
                <div className="dn-total-value">{fmtNum(allTime)}</div>
                <span className="dn-kpi-hint">IPs detected here plus the shared lists this site enforces</span>
              </div>
              <div className="dn-windows">
                <div className="dn-window"><span className="dn-label">Detected · 2 weeks</span><b>{fmtNum(s?.last_two_weeks)}</b></div>
                <div className="dn-window"><span className="dn-label">Detected · 30 days</span><b>{fmtNum(s?.last_month)}</b></div>
              </div>
              <div className={`dn-network${networkIps + sharedNetworks > 0 ? '' : ' is-off'}`}>
                <span className="dn-network-icon"><GlobalOutlined /></span>
                <div>
                  <span className="dn-label">Blocked across the ddosNull network</span>
                  <div className="dn-network-figures">
                    <span className="dn-network-value">{fmtNum(networkIps)}<small>IPs</small></span>
                    {sharedNetworks > 0 && <span className="dn-network-value is-secondary">+{fmtNum(sharedNetworks)}<small>bot networks</small></span>}
                  </div>
                </div>
              </div>
            </div>
            <div className="dn-breakdown">
              <span className="dn-label">Breakdown</span>
              {rows.map(r => (
                <div key={r.key} className={`dn-bar-row${r.on ? '' : ' is-off'}${frozenNote[r.key] ? ' is-frozen' : ''}`} style={{ ['--tone' as any]: r.tone }}>
                  {r.icon}
                  <span className="dn-bar-name">
                    {r.name}
                    <Tooltip title={r.on ? [r.help, frozenNote[r.key]].filter(Boolean).join(' ') : `${r.help} Turned off for this site.`}><ExclamationCircleOutlined className="dn-help" /></Tooltip>
                    {frozenNote[r.key] && <span className="dn-frozen">not updating</span>}
                  </span>
                  <span className="dn-bar-val">{r.on ? fmtNum(r.value) : 'off'}{r.on && r.unit ? ` ${r.unit}` : ''}</span>
                  <div className="dn-bar"><i style={{ width: `${r.on ? barPct(r.value) : 0}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
          <div className="dn-rules">
            <span className="dn-rule"><StopOutlined /> User agents blacklisted <b>{fmtNum(s?.ua_blacklisted ?? 0)}</b></span>
            <span className="dn-rule"><SafetyOutlined /> User agents allowed <b>{fmtNum(s?.ua_whitelisted ?? 0)}</b></span>
            <span className="dn-rule"><SafetyOutlined /> IPs whitelisted <b>{fmtNum(s?.ip_whitelisted ?? 0)}</b></span>
          </div>
        </>
      )}
    </section>
  )
}

// ── Recent scans ──────────────────────────────────────────────────────────────

function RecentScans({ data, loading, apiBase }: { data: InstanceData | null; loading: boolean; apiBase: string }) {
  const jobs = data?.recent_jobs || []
  return (
    <section className="dn-panel">
      <div className="dn-panel-head">
        <div>
          <h2>Recent scans</h2>
          {jobs.length > 0 && <span className="dn-count">{jobs.length}</span>}
        </div>
      </div>
      {loading && !data ? (
        <div className="dn-panel-body"><Skeleton active paragraph={{ rows: 3 }} /></div>
      ) : jobs.length === 0 ? (
        <div className="dn-empty">No scans yet. ddosNull scans automatically when your server load rises.</div>
      ) : (
        <ul className="dn-scans">
          {jobs.map(item => {
            const blocked = item.total_ips_blocked
              + (data?.instance.block_dynamic_networks ? item.dynamic_ips_count : 0)
              + (item.suspicious_network_ips ?? 0) + (item.aws_ips_blocked ?? 0) + (item.fake_uas_blocked ?? 0)
            const extras = [
              item.dynamic_networks_count > 0 ? `${item.dynamic_networks_count} networks` : null,
              (item.suspicious_networks_count ?? 0) > 0 ? `${item.suspicious_networks_count} suspicious networks` : null,
              (item.aws_ips_blocked ?? 0) > 0 ? `${item.aws_ips_blocked} cloud IPs` : null,
              (item.fake_uas_blocked ?? 0) > 0 ? `${item.fake_uas_blocked} fake bots` : null,
            ].filter(Boolean)
            return (
              <li key={item.id} className="dn-scan">
                <span className={`dn-scan-icon ${item.automated ? 'auto' : 'manual'}`}>
                  {item.automated ? <RobotOutlined /> : <HistoryOutlined />}
                </span>
                <div className="dn-scan-main">
                  <span className="dn-scan-title">
                    {blocked.toLocaleString()} IPs blocked
                    {item.ddos_mode && <span className="dn-chip tone-bad">DDoS</span>}
                  </span>
                  <span className="dn-scan-meta">
                    {new Date(item.created_at).toLocaleString()} · {item.automated ? 'Automatic' : 'Manual'}
                    {extras.length > 0 && <> · incl. {extras.join(', ')}</>}
                  </span>
                </div>
                <div className="dn-scan-side">
                  {(() => {
                    if (item.rt_trigger) {
                      const trigger = rtTriggerText(item.rt_trigger)
                      return <Tooltip title={trigger.title}><span className="dn-chip tone-warn">{trigger.label}</span></Tooltip>
                    }
                    const shown = displayLoad(item.current_load, data?.instance ?? {})
                    return (
                      <span className={`dn-chip ${shown.canBeHigh && item.current_load > 4 ? 'tone-warn' : 'tone-blue'}`}>
                        load {shown.perCpu ? `${(shown.value as number).toFixed(2)}/cpu` : item.current_load}
                      </span>
                    )
                  })()}
                  <Button size="small" href={`${apiBase}/result/${item.id}`} target="_blank" rel="noopener noreferrer">Details</Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

interface Props {
  data: TsAdminData
  mode: Mode
  setMode: (mode: Mode) => void
}

type Tab = 'dashboard' | 'report' | 'login' | 'country'

const TABS: { key: Tab; name: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', name: 'Dashboard', icon: <DashboardOutlined /> },
  { key: 'report', name: 'Bot Report', icon: <RobotOutlined /> },
  { key: 'login', name: 'Login & Forms', icon: <LockOutlined /> },
  { key: 'country', name: 'Country Blocking', icon: <FlagOutlined /> },
]

const tabFromUrl = (): Tab => {
  const wanted = new URLSearchParams(location.search).get('tab')
  return TABS.find(t => t.key === wanted)?.key ?? 'dashboard'
}

export default function WpAdminPage({ data, mode, setMode }: Props) {
  const { instanceId, wpApiToken, wpHost, ajaxUrl, nonce, apiBase, username, wpCronDisabled, isLite, proInstalled, proActivateUrl, optimizeStatus, settings: initSettings } = data || ({} as TsAdminData)

  const [instanceData, setInstanceData] = useState<InstanceData | null>(null)
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [enabled, setEnabled] = useState(initSettings?.enabled === 'yes')
  const [challengeType, setChallengeType] = useState<string>(initSettings?.challengeType ?? 'altcha')
  const [siteKey, setSiteKey] = useState(initSettings?.recaptchaSiteKey || '')
  const [secretKey, setSecretKey] = useState(initSettings?.recaptchaSecret || '')
  const [cookieSalt, setCookieSalt] = useState(initSettings?.cookieSalt || '')
  const [optimizeMode, setOptimizeMode] = useState<string>(initSettings?.optimizeMode ?? 'off')
  const [repairing, setRepairing] = useState(false)
  const [repairError, setRepairError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [connectCode, setConnectCode] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(tabFromUrl)
  // Opened tabs stay mounted, so that going back and forth loses no unsaved change.
  const [opened, setOpened] = useState<Tab[]>([tab])
  const [toForms, setToForms] = useState(0) // Goes up when the Login & Forms tab should show its forms.

  const fetchInstance = useCallback(async () => {
    if (!instanceId || !wpApiToken) return
    setLoading(true)
    setFetchError(null)
    try {
      const res = await fetch(`${apiBase}/api/wp/instance/${instanceId}/`, { headers: { 'X-WP-Token': wpApiToken } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setInstanceData(await res.json())
    } catch (e: any) {
      setFetchError(e.message || 'Failed to load instance data')
    } finally {
      setLoading(false)
    }
  }, [instanceId, wpApiToken, apiBase])

  useEffect(() => { fetchInstance() }, [fetchInstance])

  const saveSettings = async () => {
    setSaving(true)
    setSaveMsg(null)
    const body = new URLSearchParams({
      action: 'ddosnull_shield_update_settings',
      nonce,
      enabled: enabled ? 'yes' : 'no',
      challengeType,
      recaptchaSiteKey: siteKey,
      recaptchaSecret: secretKey,
      cookieSalt,
      optimizeMode,
    })
    try {
      const res = await fetch(ajaxUrl, { method: 'POST', body })
      const json = await res.json()
      setSaveMsg(json.success ? { type: 'success', text: 'Settings saved.' } : { type: 'error', text: json.data || 'Save failed.' })
    } catch {
      setSaveMsg({ type: 'error', text: 'Network error.' })
    } finally {
      setSaving(false)
    }
  }

  // Settings are locked until the site is connected, so don't ask before that.
  const showOptimizeOff = optimizeStatus === 'off' && !!instanceId

  // Installs an optimize mode; the reload shows whether it runs now.
  const turnOnOptimize = async (mode: string) => {
    setRepairing(true)
    setRepairError(null)
    try {
      const body = new URLSearchParams({ action: 'ddosnull_shield_update_settings', nonce, optimizeMode: mode })
      const json = await (await fetch(ajaxUrl, { method: 'POST', body })).json()
      if (json.success) {
        location.reload()
        return
      }
      setRepairError(json.data || 'Could not turn optimization on.')
    } catch {
      setRepairError('Network error.')
    }
    setRepairing(false)
  }

  const saveToken = useCallback((d: { token: string; username: string; instance_id?: string }) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', ajaxUrl)
    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded')
    xhr.onload = () => location.reload()
    xhr.onerror = () => location.reload()
    xhr.send(
      `action=ddosnull_shield_save_token&nonce=${encodeURIComponent(nonce)}` +
      `&token=${encodeURIComponent(d.token)}` +
      `&username=${encodeURIComponent(d.username)}` +
      `&instance_id=${encodeURIComponent(d.instance_id || '')}`
    )
  }, [ajaxUrl, nonce])

  const disconnect = () => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', ajaxUrl)
    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded')
    xhr.onload = () => location.reload()
    xhr.send(`action=ddosnull_shield_save_token&nonce=${encodeURIComponent(nonce)}&token=&username=`)
  }

  const openConnectPopup = () => {
    const code = crypto.randomUUID()
    setConnectCode(code)
    const url = `${apiBase}/wp-connect/?wp_host=${encodeURIComponent(wpHost)}&code=${code}`
    const w = 520, h = 620
    const left = window.screenX + (window.outerWidth - w) / 2
    const top = window.screenY + (window.outerHeight - h) / 2
    window.open(url, 'ddosnull-connect', `width=${w},height=${h},left=${left},top=${top}`)
  }

  // Fast path: the popup reports the connection while it is still open.
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (!e.data || e.data.type !== 'ddosnull-connect') return
      setConnectCode(null)
      saveToken(e.data)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [saveToken])

  // Slow path: poll for completion (new accounts confirm by email first).
  useEffect(() => {
    if (!connectCode) return
    const id = setInterval(async () => {
      try {
        const res = await fetch(`${apiBase}/api/wp/connect-poll/${connectCode}/`)
        const json = await res.json()
        if (json.status === 'connected') {
          clearInterval(id)
          clearTimeout(timeout)
          setConnectCode(null)
          saveToken(json)
        }
      } catch { /* keep polling on network error */ }
    }, 5000)
    const timeout = setTimeout(() => { clearInterval(id); setConnectCode(null) }, 10 * 60 * 1000)
    return () => { clearInterval(id); clearTimeout(timeout) }
  }, [connectCode, apiBase, saveToken])

  const inst = instanceData?.instance
  const ddosActive = !!inst?.ddos_mode
  const protectionDisabled = instanceData ? !!inst?.disable_all_blocks : initSettings?.disableAllBlocks === 'yes'
  const aiPaused = !!inst?.ai_paused
  const isConnected = !!(instanceId && wpApiToken)

  const [ddosMinutesLeft, setDdosMinutesLeft] = useState<number | null>(null)
  useEffect(() => {
    if (!inst?.ddos_mode || !inst.auto_ddos_enabled_at || !inst.auto_ddos_current_timeout) {
      setDdosMinutesLeft(null)
      return
    }
    const calc = () => {
      const expiresAt = new Date(inst.auto_ddos_enabled_at!).getTime() + inst.auto_ddos_current_timeout! * 60 * 1000
      setDdosMinutesLeft(Math.round((expiresAt - Date.now()) / 60000))
    }
    calc()
    const id = setInterval(calc, 60_000)
    return () => clearInterval(id)
  }, [instanceData])

  // Keep WP-Cron ticking while the page is open, then refresh the numbers.
  useEffect(() => {
    if (!isConnected) return
    const trigger = () => {
      fetch('/wp-cron.php?doing_wp_cron', { keepalive: true }).catch(() => {})
      setTimeout(fetchInstance, 8000)
    }
    trigger()
    const id = setInterval(trigger, 60_000)
    return () => clearInterval(id)
  }, [isConnected, fetchInstance])

  // The WordPress page around the app follows the color mode.
  useEffect(() => {
    const dark = mode === 'dark'
    ;[document.body, document.getElementById('wpwrap'), document.getElementById('wpcontent'), document.getElementById('ts-admin-root')]
      .forEach(el => el?.classList.toggle('ts-dark', dark))
    document.body.classList.toggle('ts-light-dn', !dark)
  }, [mode])

  // ── Tabs ────────────────────────────────────────────────────────────────────
  const openTab = (next: Tab) => {
    if (next === tab) return
    const url = new URL(location.href)
    if (next === 'dashboard') url.searchParams.delete('tab')
    else url.searchParams.set('tab', next)
    history.pushState(null, '', url)
    setTab(next)
  }
  useEffect(() => {
    const back = () => setTab(tabFromUrl())
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    setOpened(o => (o.includes(tab) ? o : [...o, tab]))
    // WordPress marks the open tab in its menu only when the page loads.
    document.querySelectorAll<HTMLAnchorElement>('#toplevel_page_ddosnull-shield .wp-submenu a').forEach(a => {
      const on = (new URL(a.href).searchParams.get('tab') ?? 'dashboard') === tab
      a.classList.toggle('current', on)
      a.parentElement?.classList.toggle('current', on)
    })
  }, [tab])
  const tabProps = (key: Tab) => ({ ajaxUrl, nonce, mode, active: tab === key })

  const sample = useMemo(() => (isConnected ? null : sampleData()), [isConnected])

  // ── Hero state ──────────────────────────────────────────────────────────────
  const state: 'idle' | 'ok' | 'warn' | 'alert' =
    !isConnected ? 'idle'
    : protectionDisabled || !enabled ? 'warn'
    : ddosActive ? 'alert'
    : 'ok'

  const heroCopy = {
    idle: { eyebrow: 'Not connected', title: <>Keep bots and DDoS floods <span className="dn-grad">off your site</span></>, sub: 'Connect a free ddosNull account to find and stop them automatically. No DNS changes, no proxy.' },
    ok: { eyebrow: 'Protection active', title: <>Your site is <span className="dn-grad">protected</span></>, sub: 'Suspicious visitors get a quick automatic check. Confirmed bots are blocked before your pages load.' },
    warn: { eyebrow: !enabled ? 'Shield disabled' : 'Dry run', title: <>Protection is <span className="dn-warn">paused</span></>, sub: !enabled ? 'The shield is switched off in the settings below, so no visitor is checked.' : 'Blocks are turned off in the ddosNull dashboard. Threats are still detected and logged, but nobody is challenged.' },
    alert: { eyebrow: 'Under attack', title: <>DDoS protection is <span className="dn-warn">active</span></>, sub: 'Every visitor is being verified until the attack ends. Real visitors pass the check automatically.' },
  }[state]
  const dotClass = state === 'ok' ? 'is-ok' : state === 'idle' ? '' : 'is-warn'

  const lastScan = instanceData?.recent_jobs?.[0]
  const lastScanBlocked = lastScan
    ? lastScan.total_ips_blocked + (inst?.block_dynamic_networks ? lastScan.dynamic_ips_count : 0)
      + (lastScan.suspicious_network_ips ?? 0) + (lastScan.aws_ips_blocked ?? 0) + (lastScan.fake_uas_blocked ?? 0)
    : 0
  const ago = (iso: string) => {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
    return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
  }
  const challenges = instanceData?.challenges_24h
  const usage = instanceData?.usage
  const checkoutAttempts = instanceData?.banned_stats?.checkout_attempts ?? 0
  const checkoutIps = instanceData?.banned_stats?.checkout_total ?? 0
  const showCheckoutKpi = checkoutAttempts > 0
  const usagePct = usage && usage.limit > 0 ? (usage.used / usage.limit) * 100 : 0
  const usageTone: 'ok' | 'warn' | 'bad' = usagePct >= 100 ? 'bad' : usagePct >= 80 ? 'warn' : 'ok'

  return (
    <div className="dn" data-theme={mode}>
      <header className="dn-topbar">
        <div className="dn-brand">
          <span className="dn-brand-mark"><img src={data.iconUrl} alt="" /></span>
          <span className="dn-brand-name">ddos<b>Null</b> Shield{isLite ? '' : ' Pro'}</span>
        </div>
        <nav className="dn-tabs" aria-label="ddosNull Shield">
          {TABS.map(t => (
            <button key={t.key} type="button" aria-current={tab === t.key ? 'page' : undefined} className={tab === t.key ? 'on' : ''} onClick={() => openTab(t.key)}>
              {t.icon} {t.name}
            </button>
          ))}
        </nav>
        <ThemeToggle mode={mode} setMode={setMode} />
      </header>

      {opened.includes('report') && <div className="dn-tab" hidden={tab !== 'report'}><ReportTab {...tabProps('report')} connected={isConnected} onConnect={() => openTab('dashboard')} /></div>}
      {opened.includes('login') && <div className="dn-tab" hidden={tab !== 'login'}><LoginTab {...tabProps('login')} toForms={toForms} /></div>}
      {opened.includes('country') && <div className="dn-tab" hidden={tab !== 'country'}><CountryTab {...tabProps('country')} dashboardUrl={`${apiBase}/instance/${instanceId}/country-block`} /></div>}

      <div className="dn-tab" hidden={tab !== 'dashboard'}>
      {/* Hero */}
      <section className={`dn-panel dn-hero state-${state}`}>
        <div className="dn-hero-copy">
          <p className="dn-eyebrow"><span className={`dn-dot ${dotClass}`} />{heroCopy.eyebrow}{isConnected && username ? ` · ${username}` : ''}</p>
          <h1 className="dn-title">{heroCopy.title}</h1>
          <p className="dn-sub">{heroCopy.sub}</p>

          {isConnected ? (
            <>
              {inst && (
                <div className="dn-site">
                  <span className="dn-site-name">{inst.name}</span>
                  <ModeIcons inst={inst} />
                </div>
              )}
              <div className="dn-actions">
                <Button type="primary" icon={<ExportOutlined />} href={`${apiBase}/instance/${instanceId}`} target="_blank" rel="noopener noreferrer">
                  Open dashboard
                </Button>
                <Button icon={<ReloadOutlined spin={loading} />} onClick={fetchInstance}>Refresh</Button>
                <Button onClick={disconnect}>Disconnect</Button>
              </div>
            </>
          ) : (
            <div className="dn-actions">
              <button type="button" className="dn-connect" onClick={openConnectPopup}>
                <span className="dn-connect-mark"><img src={data.iconUrl} alt="" /></span> Connect to ddosNull
              </button>
              {connectCode && <span className="dn-sub" style={{ alignSelf: 'center' }}>Waiting for you to finish in the popup…</span>}
            </div>
          )}
          {fetchError && <Alert type="error" message={`Could not load data from ddosNull: ${fetchError}`} showIcon />}
        </div>
        <div className="dn-hero-stage" aria-hidden="true">
          <ShieldRadar alert={state === 'alert'} className="dn-radar" />
        </div>
      </section>

      {/* Alerts */}
      {(wpCronDisabled || showOptimizeOff || optimizeStatus === 'failed' || optimizeStatus === 'pending' || (isLite && inst?.checkout_protected) || (ddosActive && !protectionDisabled) || instanceData?.high_load_text || aiPaused) && (
        <Space direction="vertical" size={10} style={{ width: '100%' }}>
          {wpCronDisabled && (
            <Alert type="warning" showIcon icon={<FieldTimeOutlined />}
              message={<strong>WP-Cron is disabled</strong>}
              description="This site defines DISABLE_WP_CRON, so scheduled tasks don't run on their own. ddosNull Shield needs WP-Cron to send load stats and scan results. Remove DISABLE_WP_CRON from wp-config.php, or set up a real system cron job that calls wp-cron.php regularly." />
          )}

          {showOptimizeOff && (
            <Alert type="warning" showIcon icon={<ThunderboltOutlined />}
              message={<strong>Optimization is off</strong>}
              description={
                <Space direction="vertical" size={8}>
                  <span>Turn it on for better performance: ddosNull Shield then stops malicious traffic before your other plugins load, so an attack costs much less server time. This uses MU plugin mode, which works on every host. You can change it under Settings below.</span>
                  <Button size="small" type="primary" loading={repairing} onClick={() => turnOnOptimize('mu')}>Turn on optimization</Button>
                  {repairError && <span className="dn-save-msg err">{repairError}</span>}
                </Space>
              } />
          )}

          {optimizeStatus === 'failed' && (
            <Alert type="warning" showIcon icon={<ThunderboltOutlined />}
              message={<strong>Optimization is not running</strong>}
              description={
                <Space direction="vertical" size={8}>
                  <span>
                    {initSettings.optimizeMode === 'auto_prepend'
                      ? 'Auto-prepend is selected, but the server is not loading it. The shield still runs, but later, so blocked requests cost more server time. If turning it on again does not help, your host may not support it: choose MU plugin under Settings below.'
                      : 'MU plugin is selected, but it is not loading. The shield still runs, but later, so blocked requests cost more server time.'}
                  </span>
                  <Button size="small" type="primary" loading={repairing} onClick={() => turnOnOptimize(initSettings.optimizeMode)}>Turn on again</Button>
                  {repairError && <span className="dn-save-msg err">{repairError}</span>}
                </Space>
              } />
          )}

          {optimizeStatus === 'pending' && (
            <Alert type="info" showIcon icon={<ThunderboltOutlined />}
              message={<strong>Optimization is starting</strong>}
              description="Auto-prepend is turned on. PHP can take a few minutes to pick it up. Reload this page to check." />
          )}

          {aiPaused && (
            <Alert type="warning" showIcon icon={<PoweroffOutlined />}
              message={<strong>Plan limit reached</strong>}
              description={
                <Space direction="vertical" size={8}>
                  <div><PlanLimitText listsUpdatedAt={inst?.shared_lists_updated_at} /></div>
                  <Button size="small" type="primary" href={`${apiBase}/account`} target="_blank" rel="noopener noreferrer">Upgrade plan</Button>
                </Space>
              } />
          )}

          {isLite && !loading && inst?.checkout_protected && (
            <Alert type="warning" showIcon icon={<CreditCardOutlined />}
              message={<strong>Checkout protection is on for your account, but needs the Pro plugin</strong>}
              description={
                <Space direction="vertical" size={8}>
                  <span>
                    Your ddosNull account has WooCommerce checkout and carding protection turned on, and the free plugin doesn't support it.
                    {proInstalled ? ' ddosNull Shield Pro is already installed: activate it to protect your checkout.' : ' Install ddosNull Shield Pro to protect your checkout.'}
                  </span>
                  {proInstalled ? (
                    <Button size="small" type="primary" href={proActivateUrl}>Activate ddosNull Shield Pro</Button>
                  ) : (
                    <Button size="small" type="primary" href="https://ddosnull.com/pro/" target="_blank" rel="noopener noreferrer" icon={<CloudDownloadOutlined />}>Get ddosNull Shield Pro</Button>
                  )}
                </Space>
              } />
          )}

          {ddosActive && !protectionDisabled && inst && (
            <Alert type={inst.ddos_checkout_triggered ? 'warning' : 'success'} showIcon icon={<SafetyOutlined />}
              message={<strong>{inst.ddos_checkout_triggered ? 'DDoS mode active: checkout attack detected' : 'DDoS protection active'}</strong>}
              description={
                inst.ddos_mode_enabled_by ? (
                  <>Turned on manually by <strong>{inst.ddos_mode_enabled_by}</strong>.</>
                ) : (
                  <>
                    {inst.ddos_checkout_triggered && <>Turned on automatically because of excessive checkout requests. </>}
                    {ddosMinutesLeft !== null && <strong>Ends in {ddosMinutesLeft > 0 ? `${ddosMinutesLeft} min` : 'less than a minute'} · </strong>}
                    since {inst.auto_ddos_enabled_at ? new Date(inst.auto_ddos_enabled_at).toLocaleString() : '—'}
                    {!inst.ddos_checkout_triggered && (instanceData?.ddos_scan_info?.warnings?.length ?? 0) > 0 && (
                      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                        {instanceData!.ddos_scan_info!.warnings.map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    )}
                  </>
                )
              } />
          )}

          {isConnected && instanceData?.high_load_text && (
            <Alert type="info" showIcon message={`Your server ran under high load for ${instanceData.high_load_text} in the past 24 hours.`} />
          )}
        </Space>
      )}

      {/* Activity KPIs */}
      {isConnected && (
        <div className={`dn-kpis${showCheckoutKpi ? ' has-4' : ''}`}>
          {showCheckoutKpi && (
            <Kpi featured tone="warn" icon={<CreditCardOutlined />} label="Checkout attacks blocked"
              value={fmtNum(checkoutAttempts)}
              hint={`from ${fmtNum(checkoutIps)} fraud IP${checkoutIps === 1 ? '' : 's'}`} />
          )}
          <Kpi label="Visitors challenged · 24h" value={challenges ? fmtNum(challenges.total) : '—'} tone="blue"
            hint={challenges ? (challenges.total === 0 ? 'No suspicious visitors today' : challenges.source === 'plugin' ? 'Challenge pages served' : `${fmtNum(challenges.unique_ips)} unique IPs`) : undefined} />
          <Kpi label="Last scan" value={lastScan ? ago(lastScan.created_at) : 'None yet'} tone={lastScan?.ddos_mode ? 'bad' : 'blue'}
            hint={lastScan ? `${lastScanBlocked.toLocaleString()} IPs blocked${lastScan.ddos_mode ? ' · DDoS' : ''}` : 'Runs automatically when load rises'} />
          {usage ? (
            <Kpi label={`${usage.plan_name} plan · this month`} value={fmtNum(usage.used)} unit={`/ ${fmtNum(usage.limit)}`} tone={usageTone}
              meter={usagePct} high={usagePct >= 80}
              hint={
                <>
                  {usagePct >= 100 ? 'Limit reached' : `${Math.round(usagePct)}% of AI tokens used`}
                  {(usagePct >= 80 || usage.plan_slug === 'free') && (
                    <> · <a className="dn-upgrade" href={`${apiBase}/account`} target="_blank" rel="noopener noreferrer">Upgrade</a></>
                  )}
                </>
              } />
          ) : (
            <Kpi label="Plan · this month" value="—" tone="dim" />
          )}
        </div>
      )}

      {/* Threats blocked: banned IPs + stats + network intel */}
      {isConnected && <ThreatsPanel data={instanceData} loading={loading} />}

      {/* Traffic graph */}
      {isConnected && instanceData?.has_stats && instanceData.graph_data && (
        <TrafficGraph data={instanceData.graph_data} markers={instanceData.scan_markers || []}
          instanceId={instanceId} apiBase={apiBase} wpApiToken={wpApiToken} mode={mode} loads={instanceData.loads} host={instanceData.instance} />
      )}

      {/* Recent scans */}
      {isConnected && <RecentScans data={instanceData} loading={loading} apiBase={apiBase} />}

      {/* Not connected: what works already, what the account adds, and a sample of the panels above */}
      {sample && (
        <>
          <FreePanel {...tabProps('dashboard')} onOpen={target => {
            if (target === 'forms') setToForms(n => n + 1)
            openTab(target === 'forms' ? 'login' : target)
          }} />
          <ConnectBenefits isLite={isLite} />
          <SamplePreview action={<Button type="primary" onClick={openConnectPopup}>Connect for free</Button>}>
            <ThreatsPanel data={sample} loading={false} sample />
            <TrafficGraph data={sample.graph_data!} markers={sample.scan_markers!} instanceId="" apiBase={apiBase} wpApiToken="" mode={mode} loads={sample.loads} />
            <RecentScans data={sample} loading={false} apiBase={apiBase} />
          </SamplePreview>
        </>
      )}

      {/* Settings */}
      <section className={`dn-panel${!isConnected ? ' dn-locked' : ''}`}>
        <div className="dn-panel-head"><div><h2>Settings</h2><span className="dn-count">{isConnected ? 'this site' : 'connect to change'}</span></div></div>
        <div className="dn-settings">
          <div className="dn-setting">
            <div>
              <div className="dn-setting-title">Enable shield</div>
              <div className="dn-setting-desc">Check visitors against the ddosNull block lists on every request.</div>
            </div>
            <Switch checked={enabled} onChange={setEnabled} />
          </div>

          <div className="dn-setting">
            <div className="dn-setting-full">
              <div className="dn-setting-title">Challenge type</div>
              <div className="dn-setting-desc" style={{ marginBottom: 10 }}>What suspicious visitors see before they're let through.</div>
              <Choice value={challengeType} onChange={setChallengeType} options={[
                { value: 'altcha', name: 'ALTCHA (recommended)', desc: 'Privacy-friendly proof-of-work check handled by ddosNull. Most real visitors pass without clicking anything.' },
                { value: 'recaptcha', name: 'Google reCAPTCHA v2', desc: 'Requires your own reCAPTCHA keys.' },
              ]} />
              {challengeType === 'recaptcha' && (
                <div className="dn-fields" style={{ marginTop: 12 }}>
                  <label className="dn-field"><span>reCAPTCHA site key</span><Input value={siteKey} onChange={e => setSiteKey(e.target.value)} placeholder="6Le..." /></label>
                  <label className="dn-field"><span>reCAPTCHA secret key</span><Input.Password value={secretKey} onChange={e => setSecretKey(e.target.value)} placeholder="6Le..." /></label>
                </div>
              )}
            </div>
          </div>

          <div className="dn-setting">
            <div className="dn-setting-full">
              <label className="dn-field">
                <span className="dn-setting-title" style={{ color: 'var(--text)' }}>Cookie salt</span>
                <Input value={cookieSalt} onChange={e => setCookieSalt(e.target.value)} style={{ maxWidth: 420 }} />
                <span className="dn-setting-desc">Changing this signs every verified visitor out, so they'll be checked again.</span>
              </label>
            </div>
          </div>

          <div className="dn-setting">
            <div>
              <div className="dn-setting-title">Optimize ddosNull</div>
              <div className="dn-setting-desc">Stop malicious traffic before other plugins, or WordPress itself, load, so a flood doesn't cost full page renders.</div>
            </div>
            <Switch checked={optimizeMode !== 'off'} onChange={checked => setOptimizeMode(checked ? (optimizeMode === 'off' ? 'mu' : optimizeMode) : 'off')} />
            {optimizeMode !== 'off' && (
              <div className="dn-setting-full" style={{ marginTop: 6 }}>
                <Choice value={optimizeMode} onChange={setOptimizeMode} options={[
                  { value: 'mu', name: 'MU plugin', desc: 'Loads before other plugins, after WordPress core starts. Works on every host.' },
                  { value: 'auto_prepend', name: 'Auto-prepend', desc: 'Blocks and challenges suspicious traffic, including the verification page, before WordPress loads at all. Lightest on the server during a flood. Needs PHP-FPM, CGI/LiteSpeed, or Apache mod_php with a writable .htaccess or .user.ini.' },
                ]} />
              </div>
            )}
          </div>
        </div>
        <div className="dn-save">
          <Button type="primary" loading={saving} onClick={saveSettings}>Save settings</Button>
          {saveMsg && <span className={`dn-save-msg ${saveMsg.type === 'success' ? 'ok' : 'err'}`}>{saveMsg.text}</span>}
        </div>
      </section>
      </div>
    </div>
  )
}
