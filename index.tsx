// Source: https://github.com/disprozzy/ddosnull-shield-js-source
import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import WpAdminPage from './WpAdminPage'
import { buildTheme, ColorModeContext } from '../v2/color-mode'
import css from './admin-v2.css?inline'

const SYSTEM_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

// The bundle is a single script enqueued by the plugin, so the stylesheet is
// carried inline and attached once here rather than shipped as a second file.
if (!document.getElementById('dn-admin-v2-css')) {
  const style = document.createElement('style')
  style.id = 'dn-admin-v2-css'
  style.textContent = css
  document.head.appendChild(style)
}

function WpAdminRoot() {
  const [mode, setMode] = useState<'light' | 'dark'>(() => {
    try {
      const stored = localStorage.getItem('ddosnull_colorMode')
      if (stored === 'light' || stored === 'dark') return stored
    } catch { /* storage blocked */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    try { localStorage.setItem('ddosnull_colorMode', mode) } catch { /* storage blocked */ }
  }, [mode])

  const themeConfig = useMemo(() => {
    const base = buildTheme(mode)
    return { ...base, token: { ...base.token, fontFamily: SYSTEM_FONT } }
  }, [mode])

  return (
    <ColorModeContext.Provider value={{ mode, setMode: (m: string) => setMode(m === 'light' ? 'light' : 'dark') }}>
      <ConfigProvider theme={themeConfig}>
        <WpAdminPage data={(window as any).ddosnullShieldAdminData} mode={mode} setMode={setMode} />
      </ConfigProvider>
    </ColorModeContext.Provider>
  )
}

const el = document.getElementById('ts-admin-root')
if (el) {
  createRoot(el).render(<WpAdminRoot />)
}
