import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/nunito/500.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './index.css';
import { App } from './App';
import { DisplayScaleProvider } from './hooks/useDisplayScale';
import { SoundProvider } from './hooks/useSound';
import { ThemeProvider } from './hooks/useTheme';
import { I18nProvider } from './i18n';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <SoundProvider>
        <I18nProvider>
          <DisplayScaleProvider>
            <App />
          </DisplayScaleProvider>
        </I18nProvider>
      </SoundProvider>
    </ThemeProvider>
  </StrictMode>,
);
