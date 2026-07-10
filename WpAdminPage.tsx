import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Grid,
  Input,
  List,
  Radio,
  Row,
  Skeleton,
  Space,
  Statistic,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  ApartmentOutlined,
  CalendarOutlined,
  CloudDownloadOutlined,
  CreditCardOutlined,
  ExclamationCircleOutlined,
  FieldTimeOutlined,
  GlobalOutlined,
  HistoryOutlined,
  PauseCircleOutlined,
  PoweroffOutlined,
  ReloadOutlined,
  RobotOutlined,
  SafetyOutlined,
  StopOutlined,
  SyncOutlined,
  ThunderboltOutlined,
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

const { Title, Text } = Typography

interface TsAdminData {
  instanceId: string
  wpApiToken: string
  wpHost: string
  ajaxUrl: string
  nonce: string
  apiBase: string
  username: string
  isLite: boolean
  proInstalled: boolean
  proActivateUrl: string
  settings: {
    enabled: string
    challengeType: string
    recaptchaSiteKey: string
    recaptchaSecret: string
    cookieSalt: string
    ddosMode: string
    disableAllBlocks: string
    earlyLoading: string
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
  ddos_mode: boolean
  aws_ips_blocked?: number
  fake_uas_blocked?: number
}

interface InstanceData {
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
    protection_suspended: boolean
    block_aws_ips: boolean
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
    ua_blacklisted?: number
    ua_whitelisted?: number
    ip_whitelisted?: number
    cloud_ips_total?: number
    fake_uas_total?: number
  }
  recent_jobs?: RecentJob[]
  graph_data?: { date: string; load: number; rpm: number }[]
  scan_markers?: { date: string; blocked: number; ddos_mode?: boolean }[]
  ddos_scan_info?: { warnings: string[] } | null
}

// ── Mode icons ────────────────────────────────────────────────────────────────

const WpModeIcon = ({ icon, title, active, activeColor = '#1677ff', size = 16 }: {
  icon: React.ReactNode
  title: string
  active: boolean
  activeColor?: string
  size?: number
}) => (
  <Tooltip title={title}>
    <span style={{ color: active ? activeColor : '#888', fontSize: size, lineHeight: 1, opacity: active ? 1 : 0.35, cursor: 'help' }}>
      {icon}
    </span>
  </Tooltip>
)

const buildWpModeIcons = (inst: InstanceData['instance'], _mode: 'light' | 'dark') => {
  const defs = [
    { key: 'scan',     icon: <SyncOutlined />,       title: 'Automatic Scans',                        active: inst.automatic_scans_enabled,       color: '#1677ff', size: 16 },
    { key: 'ddos',     icon: <SafetyOutlined />,      title: inst.ddos_checkout_triggered ? 'DDoS Mode (Checkout Attack)' : inst.auto_ddos_enabled_at ? 'DDoS Auto Mode' : 'DDoS Mode', active: inst.ddos_mode, color: inst.ddos_checkout_triggered ? '#fa8c16' : inst.auto_ddos_enabled_at ? '#52c41a' : '#69c0ff', size: 18 },
    { key: 'checkout', icon: <CreditCardOutlined />,  title: 'Checkout Protected',                     active: inst.checkout_protected,            color: '#4096ff', size: 16 },
    { key: 'dyn',      icon: <ApartmentOutlined />,   title: inst.block_dynamic_networks_global ? 'Block Dynamic Networks (incl. global)' : 'Block Dynamic Networks', active: inst.block_dynamic_networks, color: inst.block_dynamic_networks_global ? '#006d75' : '#13c2c2', size: 16 },
    { key: '403',      icon: <StopOutlined />,        title: 'Hard Block (403) for Dynamic Networks',  active: inst.use_403_blocks,                color: '#f5a48b', size: 16 },
    { key: 'susp',     icon: <ThunderboltOutlined />, title: 'Auto-block Suspicious Networks',         active: inst.auto_block_suspicious_networks, color: '#b37feb', size: 16 },
    { key: 'pause',    icon: <PauseCircleOutlined />, title: 'Dry Run — reCAPTCHA Disabled',           active: inst.disable_all_blocks,            color: '#ffa940', size: 16 },
  ]
  return [...defs.filter(d => d.active), ...defs.filter(d => !d.active)]
}

// ── Inline load graph (no ColorModeContext dependency) ────────────────────────

const RANGE_OPTIONS = ['2h', '6h', '1d', '3d', '1w']

interface GraphProps {
  data: { date: string; load: number; rpm: number }[]
  markers: { date: string; blocked: number; ddos_mode?: boolean }[]
  instanceId: string
  apiBase: string
  wpApiToken: string
}

function AdminLoadGraph({ data, markers, instanceId, apiBase, wpApiToken }: GraphProps) {
  const [range, setRange] = useState('2h')
  const [graphData, setGraphData] = useState(data)
  const [scanMarkers, setScanMarkers] = useState(markers)
  const [loading, setLoading] = useState(false)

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
        const res = await fetch(
          `${apiBase}/api/wp/instance/${instanceId}/graph_data/?range=${r}`,
          { headers: { 'X-WP-Token': wpApiToken } }
        )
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

  const processed = useMemo(
    () => graphData.map((d) => ({ ...d, ts: new Date(d.date).getTime() })),
    [graphData]
  )
  const processedMarkers = useMemo(
    () => scanMarkers.map((m) => ({ ...m, ts: new Date(m.date).getTime() })),
    [scanMarkers]
  )

  const fmt = (ts: number) =>
    range === '1d' || range === '3d' || range === '1w'
      ? new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <Card
      title="RPM vs Load"
      size="small"
      loading={loading}
      extra={
        <Space size={4}>
          {RANGE_OPTIONS.map((r) => (
            <Button
              key={r}
              size="small"
              type={range === r ? 'primary' : 'default'}
              onClick={() => handleRange(r)}
            >
              {r}
            </Button>
          ))}
        </Space>
      }
      bodyStyle={{ padding: '10px 0 0', height: 300 }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={processed} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
          <XAxis dataKey="ts" type="number" domain={['dataMin', 'dataMax']} tickFormatter={fmt} tick={{ fontSize: 12 }} minTickGap={35} />
          <YAxis yAxisId="left" stroke="#1890ff" tick={{ fontSize: 12 }} width={40} />
          <YAxis yAxisId="right" orientation="right" stroke="#faad14" tick={{ fontSize: 12 }} width={40} />
          <RechartTooltip labelFormatter={(v: number) => new Date(v).toLocaleString()} />
          <Line yAxisId="left" type="monotone" dataKey="rpm" stroke="#1890ff" dot={false} strokeWidth={2} name="RPM" />
          <Line yAxisId="right" type="monotone" dataKey="load" stroke="#faad14" dot={false} strokeWidth={2} name="1 min Load" />
          {processedMarkers.map((m, i) => (
            <ReferenceLine
              key={i}
              x={m.ts}
              yAxisId="left"
              stroke="#ff4d4f"
              strokeDasharray="3 3"
              label={({ viewBox }: any) => (
                <g>
                  <text x={viewBox.x + 4} y={viewBox.y + 14} fill="#ff4d4f" fontSize={11} fontWeight={500}>
                    {m.blocked} IPs
                  </text>
                  {m.ddos_mode && (
                    <text x={viewBox.x + 4} y={viewBox.y + 26} fill="#faad14" fontSize={10} fontWeight={500}>
                      DDoS
                    </text>
                  )}
                </g>
              )}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </Card>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

interface Props {
  data: TsAdminData
  mode: 'light' | 'dark'
  setMode: (mode: 'light' | 'dark') => void
}

export default function WpAdminPage({ data, mode, setMode }: Props) {
  const { instanceId, wpApiToken, wpHost, ajaxUrl, nonce, apiBase, username, isLite, proInstalled, proActivateUrl, settings: initSettings } = data || {}

  const [instanceData, setInstanceData] = useState<InstanceData | null>(null)
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [enabled, setEnabled] = useState(initSettings?.enabled === 'yes')
  const [challengeType, setChallengeType] = useState(initSettings?.challengeType ?? 'altcha')
  const [siteKey, setSiteKey] = useState(initSettings?.recaptchaSiteKey || '')
  const [secretKey, setSecretKey] = useState(initSettings?.recaptchaSecret || '')
  const [cookieSalt, setCookieSalt] = useState(initSettings?.cookieSalt || '')
  const [earlyLoading, setEarlyLoading] = useState(initSettings?.earlyLoading === 'yes')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [connectCode, setConnectCode] = useState<string | null>(null)

  const fetchInstance = useCallback(async () => {
    if (!instanceId || !wpApiToken) return
    setLoading(true)
    setFetchError(null)
    try {
      const res = await fetch(`${apiBase}/api/wp/instance/${instanceId}/`, {
        headers: { 'X-WP-Token': wpApiToken },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setInstanceData(await res.json())
    } catch (e: any) {
      setFetchError(e.message || 'Failed to load instance data')
    } finally {
      setLoading(false)
    }
  }, [instanceId, wpApiToken, apiBase])

  useEffect(() => {
    fetchInstance()
  }, [fetchInstance])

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
      earlyLoading: earlyLoading ? 'yes' : 'no',
    })
    try {
      const res = await fetch(ajaxUrl, { method: 'POST', body })
      const json = await res.json()
      if (json.success) {
        setSaveMsg({ type: 'success', text: 'Settings saved.' })
      } else {
        setSaveMsg({ type: 'error', text: json.data || 'Save failed.' })
      }
    } catch {
      setSaveMsg({ type: 'error', text: 'Network error.' })
    } finally {
      setSaving(false)
    }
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

  // Listen for postMessage connect (fast path: popup completes while still open)
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (!e.data || e.data.type !== 'ddosnull-connect') return
      setConnectCode(null)
      const xhr = new XMLHttpRequest()
      xhr.open('POST', ajaxUrl)
      xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded')
      xhr.onload = () => location.reload()
      xhr.onerror = () => location.reload()
      xhr.send(
        `action=ddosnull_shield_save_token&nonce=${encodeURIComponent(nonce)}` +
        `&token=${encodeURIComponent(e.data.token)}` +
        `&username=${encodeURIComponent(e.data.username)}` +
        `&instance_id=${encodeURIComponent(e.data.instance_id || '')}`
      )
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [ajaxUrl, nonce])

  // Poll for connect completion (handles new-account email-activation flow)
  useEffect(() => {
    if (!connectCode) return
    const saveToken = (d: { token: string; username: string; instance_id: string }) => {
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
    }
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
  }, [connectCode, apiBase, ajaxUrl, nonce])

  const ddosBanner = instanceData?.instance?.ddos_mode
  const protectionDisabled = instanceData
    ? !!instanceData.instance?.disable_all_blocks
    : initSettings?.disableAllBlocks === 'yes'
  const protectionSuspended = !!instanceData?.instance?.protection_suspended

  const [ddosMinutesLeft, setDdosMinutesLeft] = useState<number | null>(null)
  useEffect(() => {
    const inst = instanceData?.instance
    if (!inst?.ddos_mode || !inst.auto_ddos_enabled_at || !inst.auto_ddos_current_timeout) {
      setDdosMinutesLeft(null)
      return
    }
    const calc = () => {
      const enabledAt = new Date(inst.auto_ddos_enabled_at!).getTime()
      const expiresAt = enabledAt + inst.auto_ddos_current_timeout! * 60 * 1000
      setDdosMinutesLeft(Math.round((expiresAt - Date.now()) / 60000))
    }
    calc()
    const id = setInterval(calc, 60_000)
    return () => clearInterval(id)
  }, [instanceData])

  const isConnected = !!(instanceId && wpApiToken)
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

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

  useEffect(() => {
    const dark = mode === 'dark'
    const toggle = (el: Element | null) => el?.classList.toggle('ts-dark', dark)
    toggle(document.body)
    toggle(document.getElementById('wpwrap'))
    toggle(document.getElementById('wpcontent'))
    toggle(document.getElementById('ts-admin-root'))
  }, [mode])

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', padding: '20px 0' }}>

      {/* Connection card */}
      <Card size="small">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <div>
            {isConnected ? (
              <div style={{ display: 'flex', alignItems: 'stretch', gap: 8, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                <button style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '8px 20px', border: `2px solid ${mode === 'dark' ? '#4caf50' : '#357e38'}`, borderRadius: 6, background: 'transparent', cursor: 'default', color: 'inherit', flexShrink: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: mode === 'dark' ? '#66bb6a' : '#46b450', fontSize: 16 }}>✓</span>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>Connected to</span>
                    </div>
                    {username && (
                      <span style={{ fontSize: 11, color: mode === 'dark' ? '#666' : '#aaa', fontWeight: 400, paddingLeft: 22 }}>as {username}</span>
                    )}
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <img src={`${apiBase}/static/analyzer/img/ddosnull.icon.png`} alt="" style={{ width: 30, height: 30 }} />
                    <span style={{ fontSize: 18, fontWeight: 700 }}>ddos<span style={{ color: '#0d7bce' }}>Null</span></span>
                  </div>
                </button>
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
                  {instanceData && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 16, fontWeight: 700 }}>{instanceData.instance.name}</span>
                      {buildWpModeIcons(instanceData.instance, mode).map(m => (
                        <WpModeIcon key={m.key} icon={m.icon} title={m.title} active={m.active} activeColor={m.color} size={m.size + 4} />
                      ))}
                    </div>
                  )}
                  <Space size="small">
                    <Button
                      size="small"
                      onClick={() => {
                        const xhr = new XMLHttpRequest()
                        xhr.open('POST', ajaxUrl)
                        xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded')
                        xhr.onload = () => location.reload()
                        xhr.send(`action=ddosnull_shield_save_token&nonce=${encodeURIComponent(nonce)}&token=&username=`)
                      }}
                    >
                      Disconnect
                    </Button>
                    <Button
                      size="small"
                      href={`${apiBase}/instance/${instanceId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Dashboard
                    </Button>
                    <Button size="small" icon={<ReloadOutlined spin={loading} />} onClick={fetchInstance} />
                  </Space>
                </div>
              </div>
            ) : (
              <button
                onClick={openConnectPopup}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 20px', height: 40, border: '2px solid #0d7bce', borderRadius: 6, background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: 'inherit' }}
              >
                Connect to
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <img src={`${apiBase}/static/analyzer/img/ddosnull.icon.png`} alt="" style={{ width: 18, height: 18 }} />
                  <span style={{ fontSize: 15, fontWeight: 700 }}>ddos<span style={{ color: '#0d7bce' }}>Null</span></span>
                </div>
              </button>
            )}
            {fetchError && <Alert type="error" message={fetchError} style={{ marginTop: 8 }} showIcon />}
          </div>
          <Switch
            checkedChildren="🌛"
            unCheckedChildren="🔆"
            checked={mode === 'dark'}
            onChange={(checked) => setMode(checked ? 'dark' : 'light')}
          />
        </div>
      </Card>

      {/* Protection disabled banner */}
      {protectionDisabled && (
        <Alert
          type="warning"
          showIcon
          message="Protection is currently disabled"
          description="All blocks are turned off from the ddosNull dashboard. Visitors will not be challenged regardless of their IP or status."
        />
      )}

      {/* Protection suspended banner */}
      {!loading && instanceData?.instance?.protection_suspended && (
        <Alert
          type="error"
          showIcon
          icon={<PoweroffOutlined />}
          message={<span style={{ fontWeight: 700 }}>Protection Suspended — Plan Limit Reached</span>}
          description={
            <Space direction="vertical" size={8}>
              <span>Your account has reached its monthly request limit. All protection is currently disabled — scans and automatic blocking are paused until your plan limit resets or you upgrade your plan.</span>
              <Button
                size="small"
                href={`${apiBase}/account`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Go to Dashboard
              </Button>
            </Space>
          }
        />
      )}

      {/* Pro plugin required banner (account has checkout protection but free plugin is active) */}
      {isLite && !loading && instanceData?.instance?.checkout_protected && (
        <Alert
          type="warning"
          showIcon
          icon={<CreditCardOutlined />}
          message={<strong>Checkout Protection is enabled on your account — Pro plugin required</strong>}
          description={
            <Space direction="vertical" size={8}>
              <span>
                Your ddosNull account has WooCommerce checkout / carding bot protection active, but you're running the free plugin which doesn't support this feature.
                {proInstalled
                  ? ' ddosNull Shield Pro is already installed — activate it to enable checkout protection on this site.'
                  : ' Install ddosNull Shield Pro to enable checkout protection on this site.'}
              </span>
              {proInstalled ? (
                <Button size="small" type="primary" href={proActivateUrl}>
                  Activate ddosNull Shield Pro
                </Button>
              ) : (
                <Button
                  size="small"
                  type="primary"
                  href="https://ddosnull.com/pro/"
                  target="_blank"
                  rel="noopener noreferrer"
                  icon={<CloudDownloadOutlined />}
                >
                  Get ddosNull Shield Pro
                </Button>
              )}
            </Space>
          }
        />
      )}

      {/* DDoS mode banner */}
      {!protectionDisabled && ddosBanner && (() => {
        const inst = instanceData!.instance
        const isCheckout = inst.ddos_checkout_triggered
        const enabledBy  = inst.ddos_mode_enabled_by
        return (
          <Alert
            type={isCheckout ? 'warning' : 'success'}
            showIcon
            icon={<SafetyOutlined />}
            message={
              <strong>
                {isCheckout ? 'DDoS Mode Active — Checkout Attack Detected' : 'DDoS Protection Active'}
              </strong>
            }
            description={
              enabledBy ? (
                <>Manually enabled by <strong>{enabledBy}</strong>.</>
              ) : (
                <>
                  {isCheckout && <>Automatically enabled due to excessive checkout requests.{' '}</>}
                  {ddosMinutesLeft !== null && (
                    <strong>
                      Expires in {ddosMinutesLeft > 0 ? `${ddosMinutesLeft} min` : 'less than a minute'}
                      {' · '}
                    </strong>
                  )}
                  since{' '}
                  {inst.auto_ddos_enabled_at
                    ? new Date(inst.auto_ddos_enabled_at).toLocaleString()
                    : '—'}
                </>
              )
            }
          />
        )
      })()}

      {/* DDoS attack details */}
      {!protectionDisabled && ddosBanner &&
        !instanceData?.instance?.ddos_mode_enabled_by &&
        !instanceData?.instance?.ddos_checkout_triggered &&
        (instanceData?.ddos_scan_info?.warnings?.length ?? 0) > 0 && (
        <Alert
          type="warning"
          showIcon
          message={<strong>DDoS Attack Detected</strong>}
          description={
            <Space direction="vertical" size={2}>
              {instanceData!.ddos_scan_info!.warnings.map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </Space>
          }
        />
      )}

      {/* Load stats */}
      {isConnected && !protectionSuspended && (
        <Row gutter={[8, 8]}>
          {(['l1', 'l5', 'l15'] as const).map((k, i) => (
            <Col xs={8} key={k}>
              <Card size="small" bordered={false} style={{ textAlign: 'center' }} bodyStyle={{ padding: '12px 4px' }}>
                <Skeleton loading={loading} active paragraph={false}>
                  <Statistic
                    title={['1m', '5m', '15m'][i]}
                    value={instanceData?.loads?.[k] ?? '—'}
                    precision={2}
                    valueStyle={{
                      fontSize: 16,
                      color: k === 'l1' && (instanceData?.loads?.l1 || 0) > 4 ? '#cf1322' : '#3f8600',
                    }}
                  />
                </Skeleton>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* High load warning */}
      {isConnected && !protectionSuspended && instanceData?.high_load_text && (
        <Alert
          message={`The server experienced high load for ${instanceData.high_load_text} in the past 24 hours.`}
          type="info"
          showIcon
        />
      )}

      {/* Load graph */}
      {isConnected && !protectionSuspended && instanceData?.has_stats && instanceData.graph_data && (
        <AdminLoadGraph
          data={instanceData.graph_data}
          markers={instanceData.scan_markers || []}
          instanceId={instanceId}
          apiBase={apiBase}
          wpApiToken={wpApiToken}
        />
      )}

      {/* Banned IPs stats */}
      {isConnected && !protectionSuspended && (
        <Card title="Banned IPs" size="small">
          <Skeleton loading={loading} active paragraph={{ rows: 1 }}>
            <Row gutter={[0, 16]} style={{ textAlign: 'center' }}>
              <Col xs={12} md={6}>
                <Statistic title="Last 2 Weeks" value={instanceData?.banned_stats?.last_two_weeks ?? '—'} prefix={<CalendarOutlined />} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic title="Last Month" value={instanceData?.banned_stats?.last_month ?? '—'} prefix={<CalendarOutlined />} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title={
                    <Space size={4}>
                      Total
                      {instanceData?.banned_stats && (
                        (instanceData.instance?.block_aws_ips && (instanceData.banned_stats.cloud_ips_total ?? 0) > 0) ||
                        (instanceData.banned_stats.fake_uas_total ?? 0) > 0
                      ) && (
                        <Tooltip title={[
                          instanceData.instance?.block_aws_ips && (instanceData.banned_stats?.cloud_ips_total ?? 0) > 0
                            ? `${instanceData.banned_stats!.cloud_ips_total} cloud blocked IPs`
                            : null,
                          (instanceData.banned_stats?.fake_uas_total ?? 0) > 0
                            ? `${instanceData.banned_stats!.fake_uas_total} fake bot IPs`
                            : null,
                        ].filter(Boolean).join(', ')}>
                          <ExclamationCircleOutlined style={{ color: '#8c8c8c', cursor: 'help' }} />
                        </Tooltip>
                      )}
                    </Space>
                  }
                  value={
                    instanceData?.banned_stats
                      ? instanceData.banned_stats.total +
                        (instanceData.banned_stats.blacklist_instance ?? 0) +
                        (instanceData.banned_stats.blacklist_global ?? 0) +
                        (instanceData.instance?.block_aws_ips ? (instanceData.banned_stats.cloud_ips_total ?? 0) : 0) +
                        (instanceData.banned_stats.fake_uas_total ?? 0)
                      : '—'
                  }
                  prefix={<FieldTimeOutlined />}
                />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="Checkout Fraud"
                  value={instanceData?.banned_stats?.checkout_total ?? 0}
                  prefix={<CreditCardOutlined />}
                  valueStyle={{ color: (instanceData?.banned_stats?.checkout_total ?? 0) > 0 ? '#fa8c16' : undefined }}
                />
              </Col>

            </Row>
          </Skeleton>
        </Card>
      )}

      {/* Stats */}
      {isConnected && !protectionSuspended && (
        <Card title="Stats" size="small">
          <Skeleton loading={loading} active paragraph={{ rows: 1 }}>
            <Row gutter={[0, 16]} style={{ textAlign: 'center' }}>
              <Col xs={12} md={6}>
                <Statistic
                  title={
                    <Space size={4}>
                      Bot Networks Blacklisted
                      <Tooltip title="Automatically identified bot networks — IP ranges with concentrated suspicious or bot-like activity, blocked dynamically based on scan analysis.">
                        <ExclamationCircleOutlined style={{ color: '#8c8c8c', cursor: 'help' }} />
                      </Tooltip>
                    </Space>
                  }
                  value={instanceData?.banned_stats?.networks_count ?? 0}
                  prefix={<GlobalOutlined />}
                  valueStyle={{ color: instanceData?.instance?.block_dynamic_networks ? undefined : '#bbb' }}
                />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="UA Blacklisted"
                  value={instanceData?.banned_stats?.ua_blacklisted ?? 0}
                  prefix={<ExclamationCircleOutlined />}
                />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="UA Whitelisted"
                  value={instanceData?.banned_stats?.ua_whitelisted ?? 0}
                  prefix={<HistoryOutlined />}
                />
              </Col>
              <Col xs={12} md={6}>
                <Statistic
                  title="IPs Whitelisted"
                  value={instanceData?.banned_stats?.ip_whitelisted ?? 0}
                  prefix={<SafetyOutlined />}
                />
              </Col>
            </Row>
          </Skeleton>
        </Card>
      )}

      {/* Recent scans */}
      {isConnected && !protectionSuspended && (
        <Card title="Recent Scans" size="small">
          <List
            loading={loading}
            dataSource={instanceData?.recent_jobs || []}
            locale={{ emptyText: 'No scans yet.' }}
            renderItem={(item) => (
              <List.Item actions={[
                <Tag color="blue">Load: {item.current_load}</Tag>,
                <Button size="small" href={`${apiBase}/result/${item.id}`} target="_blank" rel="noopener noreferrer">Details</Button>,
              ]}>
                <List.Item.Meta
                  avatar={
                    item.automated
                      ? <RobotOutlined style={{ fontSize: 22, color: '#52c41a' }} />
                      : <HistoryOutlined style={{ fontSize: 22, color: '#1890ff' }} />
                  }
                  title={new Date(item.created_at).toLocaleString()}
                  description={
                    <Space size={4}>
                      <Text strong>
                        {item.total_ips_blocked + (instanceData?.instance.block_dynamic_networks ? item.dynamic_ips_count : 0) + (item.suspicious_network_ips ?? 0) + (item.aws_ips_blocked ?? 0) + (item.fake_uas_blocked ?? 0)} IPs blocked
                      </Text>
                      {item.dynamic_networks_count > 0 && (
                        <Text type="secondary">+{item.dynamic_networks_count} networks</Text>
                      )}
                      {(item.suspicious_networks_count ?? 0) > 0 && (
                        <Text type="secondary">+{item.suspicious_networks_count} suspicious networks</Text>
                      )}
                      {(item.aws_ips_blocked ?? 0) > 0 && (
                        <Text type="secondary">+ including {item.aws_ips_blocked} cloud IPs blocked</Text>
                      )}
                      {(item.fake_uas_blocked ?? 0) > 0 && (
                        <Text type="secondary">+ including {item.fake_uas_blocked} IPs with fake UA</Text>
                      )}
                      {item.ddos_mode && <Tag color="red">DDoS</Tag>}
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
        </Card>
      )}

      <Divider />

      {/* Plugin settings */}
      <Card title="Settings" size="small" style={(!isConnected || protectionSuspended) ? { opacity: 0.45, pointerEvents: 'none' } : undefined}>
        <Form layout="vertical" style={{ maxWidth: 480 }}>
          <Form.Item label="Enable Shield">
            <Switch checked={enabled} onChange={setEnabled} />
          </Form.Item>
          <Form.Item label="Challenge Type">
            <Radio.Group value={challengeType} onChange={(e) => setChallengeType(e.target.value)}>
              <Space direction="vertical" size={4}>
                <Radio value="altcha">ALTCHA - proof-of-work verification handled by ddosNull (recommended)</Radio>
                <Radio value="recaptcha">Google reCAPTCHA v2</Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
          {challengeType === 'recaptcha' && (
            <>
              <Form.Item label="reCAPTCHA Site Key">
                <Input value={siteKey} onChange={(e) => setSiteKey(e.target.value)} placeholder="6Le..." />
              </Form.Item>
              <Form.Item label="reCAPTCHA Secret Key">
                <Input.Password value={secretKey} onChange={(e) => setSecretKey(e.target.value)} placeholder="6Le..." />
              </Form.Item>
            </>
          )}
          <Form.Item label="Cookie Salt" extra="Changing this invalidates all existing verified cookies.">
            <Input value={cookieSalt} onChange={(e) => setCookieSalt(e.target.value)} />
          </Form.Item>
          <Form.Item
            label="Early Loading (MU Plugin)"
            extra="Intercepts requests before other plugins load for better performance. Installs a must-use plugin file on save."
          >
            <Switch checked={earlyLoading} onChange={setEarlyLoading} />
          </Form.Item>
          {saveMsg && (
            <Form.Item>
              <Alert type={saveMsg.type} message={saveMsg.text} showIcon />
            </Form.Item>
          )}
          <Form.Item>
            <Button type="primary" loading={saving} onClick={saveSettings}>
              Save Settings
            </Button>
          </Form.Item>
        </Form>
      </Card>

    </Space>
  )
}
