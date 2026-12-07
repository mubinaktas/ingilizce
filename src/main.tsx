import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { loadWordBank } from './lib/words';

const root = createRoot(document.getElementById('root')!);

// Kelime bankası (seviye dosyaları) yüklenmeden store kurulmamalı: App ve store
// bu yüzden yüklemeden sonra dinamik olarak içe aktarılır.
loadWordBank()
  .then(() => import('./App.tsx'))
  .then(({ default: App }) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch((e) => {
    console.error(e);
    const el = document.getElementById('root')!;
    el.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'boot-error';
    p.textContent = 'Kelime bankası yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.';
    el.appendChild(p);
  });
