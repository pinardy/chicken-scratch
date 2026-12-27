import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/fredoka';
// Order matters: the screens build on the base styles.
import './styles/base.css';
import './styles/level-select.css';
import './styles/barn.css';
import './styles/play.css';
import './styles/ink-gauge.css';
import './styles/ink-picker.css';
import './styles/eraser.css';
import './styles/knife.css';
import './styles/whistle.css';
import './styles/henhouse.css';
import './styles/undo.css';
import './styles/fog.css';
import './styles/hint.css';
import './styles/bonus.css';
import './styles/time.css';
import './styles/win.css';
import './styles/paper.css';
import './styles/settings.css';
import './styles/level-nav.css';
import './styles/daily.css';
import './styles/season.css';
import './styles/tall.css';
import './styles/boss.css';
import './styles/stamps.css';
import './styles/tilt.css';
import './styles/tune.css';
import './styles/dominoes.css';
import './styles/favourites.css';
import './styles/find-level.css';
import './styles/golden-egg.css';
import { App } from './App';
import { initMusic } from './game/music';

// Precache the app shell so the game keeps working with no network at all.
// Skipped inside an iframe (embedded previews), where service workers are not allowed.
if (window.self === window.top) registerSW({ immediate: true });

initMusic();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
