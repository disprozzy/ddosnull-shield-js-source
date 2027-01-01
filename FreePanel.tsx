// Dashboard tab, until the site is connected: what already works without an
// account, with its state on this site, and the way to its settings.
import React, { useState } from 'react'
import { Alert, Button } from 'antd'
import { FlagOutlined, FormOutlined, LockOutlined, RobotOutlined } from '@ant-design/icons'
import { fmtNum, Messages, TabProps, useTab } from './ui'

interface Overview {
  report: { total: number; bots: number }
  login: { on: boolean; failed: number; blocked: number }
  forms: number
  country: { mode: 'off' | 'blocklist' | 'allowlist'; count: number; test: boolean }
}
type Target = 'report' | 'login' | 'forms' | 'country'

const count = (n: number, one: string, many: string) => `${fmtNum(n)} ${n === 1 ? one : many}`

export default function FreePanel(props: TabProps & { onOpen: (target: Target) => void }) {
  const { data, on, messages, send } = useTab<Overview>(props, 'overview', false)
  const [turningOn, setTurningOn] = useState(false)
  const turnOn = async () => {
    setTurningOn(true)
    await send('turn_on', {})
    setTurningOn(false)
  }

  const country = data?.country
  const cards: { target: Target; icon: React.ReactNode; name: string; text: string; active?: boolean; chip?: string; state?: string | null; button: string }[] = [
    {
      target: 'report', icon: <RobotOutlined />, name: 'Bot report', text: 'Who visits your site: people, search engines, AI bots and scripts.',
      state: data && (data.report.total
        ? `${count(data.report.total, 'request', 'requests')} in 7 days, ${data.report.bots ? `${Math.max(1, Math.round((100 * data.report.bots) / data.report.total))}%` : 'none'} from bots`
        : 'Collecting data. The first numbers appear about 10 minutes after the first visits.'),
      button: 'View report',
    },
    {
      target: 'login', icon: <LockOutlined />, name: 'Login protection', text: 'Stops password guessing, and can hide your login page.',
      active: on && data?.login.on, chip: on && data?.login.on ? 'On' : 'Off',
      state: data && (!data.login.on ? 'Password guessing is not limited.'
        : data.login.failed ? `${count(data.login.failed, 'failed login', 'failed logins')} in 7 days, ${count(data.login.blocked, 'visitor', 'visitors')} blocked`
        : 'No failed logins in the last 7 days.'),
      button: data && !data.login.on ? 'Set up' : 'Settings',
    },
    {
      target: 'forms', icon: <FormOutlined />, name: 'Form spam protection', text: 'An invisible check for comments, registration, Contact Form 7 and WPForms.',
      active: on && !!data?.forms, chip: on && data?.forms ? 'On' : 'Off',
      state: data && (data.forms ? `${count(data.forms, 'form', 'forms')} protected` : 'No form is protected yet.'),
      button: data?.forms ? 'Settings' : 'Set up',
    },
    {
      target: 'country', icon: <FlagOutlined />, name: 'Country blocking', text: 'Check or block visitors from the countries you choose.',
      active: on && !!country && country.mode !== 'off' && !country.test, chip: !on || !country || country.mode === 'off' ? 'Off' : country.test ? 'Test mode' : 'On',
      state: country && (country.mode === 'off' ? 'No country is blocked.'
        : `${country.mode === 'allowlist' ? 'Only ' : ''}${count(country.count, 'country', 'countries')} ${country.mode === 'allowlist' ? 'allowed' : 'on your list'}${country.test ? ', nobody is stopped yet' : ''}`),
      button: country && country.mode !== 'off' ? 'Settings' : 'Set up',
    },
  ]

  return (
    <section className="dn-panel">
      <div className="dn-panel-head"><div><h2>Works now, no account needed</h2></div></div>
      <div className="dn-panel-body dn-stack">
        <Messages messages={messages.filter(m => m[0] !== 'success')} />
        {!on && (
          <Alert type="warning" showIcon message={<strong>ddosNull Shield is switched off</strong>}
            description="Login protection, form spam protection and country blocking don't run until you turn it on again. Your settings are kept."
            action={<Button type="primary" loading={turningOn} onClick={turnOn}>Turn on</Button>} />
        )}
        <ul className="dn-free">
          {cards.map(c => (
            <li key={c.target}>
              <div className="dn-free-head">
                <span className="dn-benefit-icon">{c.icon}</span>
                <strong>{c.name}</strong>
                {data && c.chip && <span className={`dn-chip${c.active ? ' tone-ok' : c.chip === 'Test mode' ? ' tone-warn' : ' tone-off'}`}>{c.chip}</span>}
              </div>
              <p>{c.text}</p>
              <p className="dn-free-state">{c.state ?? '\u00a0'}</p>
              <Button onClick={() => props.onOpen(c.target)} aria-label={`${c.name}: ${c.button}`}>{c.button}</Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
