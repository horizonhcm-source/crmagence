import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource/anton/latin-400.css';
import '@fontsource/dm-serif-display/latin-400.css';
import './styles.css';
import App from './App.jsx';
import { boot } from './lib/store.js';

boot();
createRoot(document.getElementById('root')).render(<App />);
