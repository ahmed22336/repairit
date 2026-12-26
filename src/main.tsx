import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './ui/styles.css';
import './ui/laptop.css';
import './ui/skin.css';
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { S, save } from './core/store';
class Guard extends Component<{ children: ReactNode }, { err: string }> {
  state = { err: '' };
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() { return this.state.err ? <div className="crash"><h1>Something broke</h1><p>{this.state.err}</p><p>Your last save is safe. Reload to continue from it.</p><button className="btn primary" onClick={() => { void save('slot3').finally(() => location.reload()); }}>Save to slot 3 and reload</button> <button className="btn" onClick={() => location.reload()}>Reload</button></div> : this.props.children; }
}
addEventListener('beforeunload', e => { if (S().screen === 'game') { void save(); e.preventDefault(); } });
createRoot(document.getElementById('root')!).render(<StrictMode><Guard><App /></Guard></StrictMode>);
