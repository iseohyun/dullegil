import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// WebApp Common GUI 공유 파일(표준 원본 무수정 복사) → 앱 토큰 → 전역 바탕
import './styles/tokens.css';
import './styles/shell.css';
import './styles/theme-icon.css';
import './styles/map.css';
import './styles/app-tokens.css';
import './styles/base.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
