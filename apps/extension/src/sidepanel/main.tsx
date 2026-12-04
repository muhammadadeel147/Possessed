import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SeanceConsole } from '@possessed/console';
import '../../../../packages/console/src/ui/console.css';
import './panel.css';
import { ExtensionBackend } from './panel-backend';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

createRoot(root).render(
  <StrictMode>
    <SeanceConsole backend={new ExtensionBackend()} />
  </StrictMode>,
);
