import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';

// Ensure country flag emojis render properly across all platforms including Windows Chromium
polyfillCountryFlagEmojis();

createRoot(document.getElementById('root')!).render(<App />);
