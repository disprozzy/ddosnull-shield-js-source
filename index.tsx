// Source: https://github.com/disprozzy/ddosnull-shield-js-source
import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider, theme } from 'antd'
import WpAdminPage from './WpAdminPage'

const lightToken = {
  colorBgLayout: '#e2e8f0',
  colorBgContainer: '#ffffff',
  colorBgElevated: '#ffffff',
  colorText: '#1e293b',
  colorTextSecondary: '#475569',
  colorTextTertiary: '#64748b',
  colorBorder: '#cbd5e1',
  colorBorderSecondary: '#e2e8f0',
  colorPrimary: '#3b82f6',
}

const darkToken = {
  colorBgLayout: '#000000',
  colorText: '#c9c8c8',
  colorPrimary: '#3b82f6',
}

function WpAdminRoot() {
  const [mode, setMode] = useState<'light' | 'dark'>(() => {
    const stored = localStorage.getItem('ddosnull_colorMode')
    if (stored === 'light' || stored === 'dark') return stored
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    localStorage.setItem('ddosnull_colorMode', mode)
  }, [mode])

  return (
    <ConfigProvider
      theme={{
        algorithm: mode === 'light' ? theme.defaultAlgorithm : theme.darkAlgorithm,
        token: mode === 'light' ? lightToken : darkToken,
      }}
    >
      <WpAdminPage data={(window as any).ddosnullShieldAdminData} mode={mode} setMode={setMode} />
    </ConfigProvider>
  )
}

const el = document.getElementById('ts-admin-root')
if (el) {
  createRoot(el).render(<WpAdminRoot />)
}
