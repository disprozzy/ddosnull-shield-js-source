import React from 'react'
import { fmtNum } from './ui'

export interface CountryHit { code: string; name: string; action: string; hits: number }

/** A country's flag. Alone in its element: on systems without flags WordPress swaps the character for an image. */
export const Flag = ({ code }: { code: string }) => (
  <span className="dn-flag" aria-hidden="true">{/^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...code.split('').map(c => 127397 + c.charCodeAt(0))) : ''}</span>
)

const ACTIONS: Record<string, { name: string; tone: string }> = {
  403: { name: 'Blocked', tone: 'bad' },
  captcha: { name: 'Asked for a check', tone: 'warn' },
  test: { name: 'Let through (test mode)', tone: 'blue' },
}

/** What the country rules did. */
export const CountryHits = ({ hits, title, note }: { hits: CountryHit[]; title: string; note?: string }) =>
  !hits.length ? null : (
    <section className="dn-panel">
      <div className="dn-panel-head"><div><h2>{title}</h2>{note && <span className="dn-count">{note}</span>}</div></div>
      <div className="dn-scroll" style={{ maxHeight: 360 }}>
        <table className="dn-table">
          <thead><tr><th>Country</th><th>What happened</th><th className="num">Requests</th></tr></thead>
          <tbody>
            {hits.map(h => (
              <tr key={h.code + h.action}>
                <td><Flag code={h.code} /> {h.name}</td>
                <td><span className={`dn-chip tone-${ACTIONS[h.action]?.tone ?? 'blue'}`}>{ACTIONS[h.action]?.name ?? h.action}</span></td>
                <td className="num">{fmtNum(h.hits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
