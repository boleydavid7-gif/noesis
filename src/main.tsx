import { store } from './lib/profile'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AskHost } from './Dialog'
import './lamplight/selection.css'
import { startSelectionIndicators } from './lamplight/selection'
import { installNativeApi } from './lib/nativeApi'
import { startLibrary } from './lib/library'
import { startIncoming } from './lib/incoming'

// A password-reset link signs in, which loads the page again for that account: remember why it was opened.
if (/[#&]type=recovery\b/.test(location.hash)) sessionStorage.setItem('noesis-recovering', '1')

// Books opened with Noesis or shared into it wait for the app to take them.
startIncoming()
const stopSelections = startSelectionIndicators()
import.meta.hot?.dispose(stopSelections)

installNativeApi()

// Libby was taken out of Noesis: the sign-in an earlier version kept on this device goes too.
try {
  store.removeItem('noesis:libby-link:v1')
} catch {
  // Storage blocked: nothing was kept.
}

// The library is read into memory first, so the app opens with every book in place.
void startLibrary().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
      <AskHost />
    </StrictMode>,
  )
})

// Keeps the app available offline once it has been opened.
if (
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  location.protocol === 'https:' &&
  location.hostname !== 'localhost'
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
