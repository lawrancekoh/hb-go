import { useEffect, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Editor from './pages/Editor';
import Settings from './pages/Settings';
import Help from './pages/Help';
import Onboarding from './components/Onboarding';
import { ToastProvider } from './components/ui/ToastContext';
import { storageService } from './services/storage';

function App() {
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Initialize IndexedDB v2 migration and onboarding state
  useEffect(() => {
    let active = true;
    const init = async () => {
      await storageService.migrateFromLegacy();
      const settings = await storageService.getSettings();
      if (!active) return;
      if (!settings.hasOnboarded) {
        setShowOnboarding(true);
      }
      window.dispatchEvent(new Event('hb_theme_changed'));
    };
    init();

    const handleReplay = () => {
      setShowOnboarding(true);
    };
    window.addEventListener('hb_replay_onboarding', handleReplay);
    return () => {
      active = false;
      window.removeEventListener('hb_replay_onboarding', handleReplay);
    };
  }, []);

  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
  };

  // Theme Logic (reads mirrored hb_theme in localStorage for instant zero-FOUC startup)
  useEffect(() => {
    const applyTheme = () => {
      const theme = localStorage.getItem('hb_theme') || 'system';
      const root = window.document.documentElement;

      root.classList.remove('light', 'dark');

      if (theme === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        root.classList.add(systemTheme);
      } else {
        root.classList.add(theme);
      }
    };

    applyTheme();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      if ((localStorage.getItem('hb_theme') || 'system') === 'system') {
        applyTheme();
      }
    };
    mediaQuery.addEventListener('change', handleSystemChange);
    window.addEventListener('hb_theme_changed', applyTheme);

    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange);
      window.removeEventListener('hb_theme_changed', applyTheme);
    };
  }, []);

  return (
    <ToastProvider>
      <Layout>
        {showOnboarding && <Onboarding onComplete={handleOnboardingComplete} />}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/editor/:id" element={<Editor />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/help" element={<Help />} />
        </Routes>
      </Layout>
    </ToastProvider>
  );
}

export default App;
