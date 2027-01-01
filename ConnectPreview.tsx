// Shown on the Dashboard tab until the site is connected: what the account
// adds, and a greyed-out dashboard with made-up numbers (always labelled).
import React from 'react'
import {
  ApartmentOutlined, BarChartOutlined, CreditCardOutlined, ExperimentOutlined, GlobalOutlined, HourglassOutlined,
  LineChartOutlined, MailOutlined, RobotOutlined, SafetyOutlined, ScheduleOutlined, UnorderedListOutlined, UserDeleteOutlined,
} from '@ant-design/icons'
import { Kpi } from './ui'
import type { InstanceData } from './WpAdminPage'

type Benefit = { icon: React.ReactNode; name: string; text: string; tag?: string }

const STOPS: Benefit[] = [
  { icon: <RobotOutlined />, name: 'Automatic traffic scans', text: 'When your server load rises, AI and rules check the recent requests. Finds bots that pretend to be normal visitors, and blocks them.' },
  { icon: <SafetyOutlined />, name: 'DDoS mode', text: 'Turns on by itself during an attack and off when it is over. Every visitor gets a quick automatic check, so your site stays online.' },
  { icon: <GlobalOutlined />, name: 'Shared threat list', text: 'Addresses banned on several other ddosNull sites are checked on yours too, before they cause trouble.' },
  { icon: <ApartmentOutlined />, name: 'Bot networks', text: 'Stops whole address ranges used by bots, so an attacker cannot just switch to the next address.' },
  { icon: <UserDeleteOutlined />, name: 'Fake Googlebots and cloud servers', text: 'Stops scrapers that call themselves a search engine or run on rented cloud servers. Real search engines get through.' },
  { icon: <HourglassOutlined />, name: 'Waiting room', tag: 'Optional', text: 'During very high load, new visitors wait a moment instead of taking the whole site down.' },
]

const SHOWS: Benefit[] = [
  { icon: <BarChartOutlined />, name: 'Analytics', text: 'See who was stopped and why: countries, networks, browsers and attacks over time.' },
  { icon: <LineChartOutlined />, name: 'Traffic and server load', text: 'Requests, load and response time in one graph, so you can see what slows your site down.' },
  { icon: <MailOutlined />, name: 'Email alerts', text: 'Know when an attack starts, or when someone tests stolen cards in your WooCommerce store.' },
  { icon: <UnorderedListOutlined />, name: 'Your own rules', text: 'Always allow or block addresses and browser names, and always check visitors on the pages you choose.' },
  { icon: <ExperimentOutlined />, name: 'Dry run', text: 'See who would be stopped before anyone is. Every visitor still gets through.' },
  { icon: <ScheduleOutlined />, name: 'Longer bot report', text: 'Your bot report in the online dashboard too, kept for longer than 30 days. Optional weekly summary by email.' },
]

const CHECKOUT: Benefit = { icon: <CreditCardOutlined />, name: 'Checkout protection', tag: 'Pro', text: 'Stops card testing and fake orders in your WooCommerce checkout.' }

const List = ({ title, items }: { title: string; items: Benefit[] }) => (
  <div>
    <h3 className="dn-label">{title}</h3>
    <ul className="dn-benefits">
      {items.map(b => (
        <li key={b.name}>
          <span className="dn-benefit-icon">{b.icon}</span>
          <div>
            <strong>{b.name}{b.tag && <span className="dn-chip tone-blue">{b.tag}</span>}</strong>
            <p>{b.text}</p>
          </div>
        </li>
      ))}
    </ul>
  </div>
)

export const ConnectBenefits = ({ isLite }: { isLite: boolean }) => (
  <section className="dn-panel">
    <div className="dn-panel-head"><div><h2>What connecting adds</h2><span className="dn-count">free account</span></div></div>
    <div className="dn-panel-body dn-benefit-groups">
      <List title="Stops bad traffic for you" items={isLite ? STOPS : [...STOPS, CHECKOUT]} />
      <List title="Shows what happens, and lets you decide" items={SHOWS} />
      <ul className="dn-notes">
        <li>The free plan covers 1 site with 150,000 AI tokens a month. If they run out, protection stays on and scans go on without AI, less often.</li>
        <li>For a scan, the plugin sends request log lines to ddosNull, with details such as address, time, page, referrer and browser name. Never page content, form entries or payment details.</li>
      </ul>
    </div>
  </section>
)

// ── Sample dashboard ──────────────────────────────────────────────────────────

const MIN = 60_000

/** Two hours of a small site: a bot flood that ends with the scan. */
export function sampleData(): InstanceData {
  const now = Math.floor(Date.now() / MIN) * MIN
  const at = (minutesAgo: number) => new Date(now - minutesAgo * MIN).toISOString()
  const graph = Array.from({ length: 61 }, (_, i) => {
    const ago = 120 - i * 2
    const wave = (speed: number) => Math.sin(i * speed) + Math.sin(i * speed * 0.37)
    // Requests jump first; load and response time follow, and take longer to recover.
    const flood = (start: number, peak: number, end: number) =>
      ago >= start || ago <= end ? 0 : ago > peak ? (start - ago) / (start - peak) : (ago - end) / (peak - end)
    return {
      date: at(ago),
      rpm: Math.round(64 + wave(1.7) * 9 + flood(76, 64, 52) * 410),
      load: Math.round((1.1 + wave(1.1) * 0.15 + flood(74, 56, 36) * 4.8) * 100) / 100,
      rt: Math.round(520 + wave(2.3) * 60 + flood(70, 54, 42) * 1300),
    }
  })
  const scan = { dynamic_ips_count: 0, suspicious_network_ips: 0, suspicious_networks_count: 0, automated: true }
  return {
    instance: {
      id: '', name: '', automatic_scans_enabled: true, ddos_mode: false, ddos_mode_enabled_by: null, auto_ddos_enabled_at: null,
      auto_ddos_timeout: 120, auto_ddos_current_timeout: 120, ddos_checkout_triggered: false, checkout_protected: false,
      block_dynamic_networks: true, block_dynamic_networks_global: true, use_403_blocks: false,
      auto_block_suspicious_networks: true, disable_all_blocks: false, block_aws_ips: true, network_intel_enabled: true,
    },
    has_stats: true,
    loads: { l1: 0.72, l5: 0.81, l15: 1.14 },
    banned_stats: {
      total: 1284, last_month: 846, last_two_weeks: 391, blacklist_instance: 6, blacklist_global: 0, networks_count: 73,
      checkout_total: 0, ua_blacklisted: 2, ua_whitelisted: 5, ip_whitelisted: 3,
      cloud_ips_total: 2150, fake_uas_total: 318, network_total: 1730, attack_ips_total: 940,
    },
    recent_jobs: [
      { ...scan, id: 1, created_at: at(56), total_ips_blocked: 212, dynamic_networks_count: 9, current_load: 5.9, ddos_mode: true, fake_uas_blocked: 4 },
      { ...scan, id: 2, created_at: at(1510), total_ips_blocked: 38, dynamic_networks_count: 2, current_load: 4.4, ddos_mode: false },
      { ...scan, id: 3, created_at: at(4230), total_ips_blocked: 61, dynamic_networks_count: 3, current_load: 4.8, ddos_mode: false, aws_ips_blocked: 12 },
    ],
    graph_data: graph,
    scan_markers: [{ date: at(56), blocked: 216, ddos_mode: true }],
  }
}

/** The greyed-out part can't be clicked, focused or read out: only the bar above it can. */
export const SamplePreview = ({ action, children }: { action: React.ReactNode; children: React.ReactNode }) => (
  <div className="dn-sample">
    <div className="dn-sample-bar">
      <span className="dn-chip tone-warn">Sample data</span>
      <span><span className="dn-sample-more">This is how your dashboard looks once connected. </span>These numbers are <strong>not from your site</strong>.</span>
      {action}
    </div>
    <div className="dn-sample-body" aria-hidden="true" {...{ inert: '' }}>
      <div className="dn-kpis">
        <Kpi label="Visitors challenged · 24h" value="1,906" hint="Challenge pages served" />
        <Kpi label="Last scan" value="56 min ago" tone="bad" hint="216 IPs blocked · DDoS" />
        <Kpi label="Free plan · this month" value="41,300" unit="/ 150,000" tone="ok" meter={28} hint="28% of AI tokens used" />
      </div>
      {children}
    </div>
  </div>
)
