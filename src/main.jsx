import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/nunito';
import './styles.css';
import App from './App.jsx';
import { registerSW } from './lib/push.js';

registerSW();
createRoot(document.getElementById('root')).render(<App />);
