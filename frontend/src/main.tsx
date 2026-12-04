import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { setUpWindowFrame } from './lib/desktop'
import { setUpErrorLog } from './lib/errorLog'
import { queryClient } from './lib/queries'
import { setUpSaveOnExit } from './lib/saveOnExit'

setUpErrorLog()
setUpWindowFrame()
setUpSaveOnExit()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
