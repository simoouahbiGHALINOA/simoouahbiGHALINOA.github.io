// SPDX-License-Identifier: MIT

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Bot, CheckCircle2, ExternalLink, KeyRound, LoaderCircle, LogOut, Save, Sparkles } from 'lucide-react';

type Settings = {
  connected: boolean;
  username: string | null;
  subreddit: string;
  time: string;
  timeZone: string;
  prompt: string;
  enabled: boolean;
  lastAttemptDate: string | null;
  lastStatus: string;
  lastMessage: string | null;
  lastPostUrl: string | null;
};

type Draft = { title: string; selftext: string };

const API_URL = import.meta.env.VITE_REDDIT_WORKER_URL?.trim().replace(/\/+$/, '') ?? '';
const ADMIN_KEY_STORAGE = 'eco-reddit-admin-key';
const DEFAULT_PROMPT = [
  'Write one original, useful Reddit text post about universal AI systems, AI agent workflows,',
  'DAG flows, scalable software architecture, and 3D visualization. Use clear, grounded language',
  'for a technical community. Avoid hype, unsupported claims, advertisements, links, and repeated',
  'phrasing. Return only a JSON object with string fields "title" and "selftext".',
].join(' ');
const EMPTY_SETTINGS: Settings = {
  connected: false,
  username: null,
  subreddit: '',
  time: '09:00',
  timeZone: 'Africa/Casablanca',
  prompt: DEFAULT_PROMPT,
  enabled: false,
  lastAttemptDate: null,
  lastStatus: 'not_configured',
  lastMessage: null,
  lastPostUrl: null,
};

async function apiRequest<T>(
  path: string,
  adminKey: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!API_URL) throw new Error('The Reddit Worker URL is not configured in the GitHub Pages build.');
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${adminKey}`,
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload
      && typeof payload.error === 'string'
      ? payload.error
      : `The Reddit service returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return payload as T;
}

export default function RedditAutomationPage() {
  const [adminKey, setAdminKey] = useState('');
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  async function loadSettings(key: string) {
    setBusy(true);
    setError('');
    try {
      const current = await apiRequest<Settings>('/api/reddit/status', key);
      setSettings(current);
      setHasSavedKey(true);
      setLoaded(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load Reddit settings.');
      setLoaded(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const savedKey = window.sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? '';
    setAdminKey(savedKey);
    setHasSavedKey(Boolean(savedKey));
    const result = new URLSearchParams(window.location.search).get('reddit');
    if (result === 'connected') {
      setNotice('Reddit connected. Configure your subreddit and schedule below.');
      window.history.replaceState(null, '', window.location.pathname);
    } else if (result) {
      setError(`Reddit connection did not finish (${result}). Check Worker logs and try again.`);
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (savedKey) void loadSettings(savedKey);
  }, []);

  function saveAdminKey() {
    const key = adminKey.trim();
    if (!key) {
      window.sessionStorage.removeItem(ADMIN_KEY_STORAGE);
      setHasSavedKey(false);
      setSettings(EMPTY_SETTINGS);
      setNotice('Admin key removed from this browser tab.');
      return;
    }
    window.sessionStorage.setItem(ADMIN_KEY_STORAGE, key);
    setAdminKey(key);
    setNotice('Admin key saved for this browser tab only.');
    void loadSettings(key);
  }

  async function connectReddit() {
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<{ authorizationUrl: string }>(
        '/api/reddit/oauth/start',
        adminKey.trim(),
        { method: 'POST' },
      );
      window.location.assign(result.authorizationUrl);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to start Reddit authorization.');
      setBusy(false);
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await apiRequest<Settings>('/api/reddit/settings', adminKey.trim(), {
        method: 'PUT',
        body: {
          subreddit: settings.subreddit.trim().replace(/^r\//i, ''),
          time: settings.time,
          prompt: settings.prompt,
          enabled: settings.enabled,
        },
      });
      setSettings(saved);
      setNotice(saved.enabled ? 'Automatic daily posting is enabled.' : 'Your settings were saved; posting remains paused.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save Reddit settings.');
    } finally {
      setBusy(false);
    }
  }

  async function generatePreview() {
    setBusy(true);
    setError('');
    setNotice('');
    setDraft(null);
    try {
      const result = await apiRequest<Draft>('/api/reddit/preview', adminKey.trim(), {
        method: 'POST',
        body: { prompt: settings.prompt },
      });
      setDraft(result);
      setNotice('Preview generated. This did not publish anything.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to generate a preview.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnectReddit() {
    if (!window.confirm('Disconnect Reddit and stop all scheduled posts?')) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<Settings>('/api/reddit/disconnect', adminKey.trim(), { method: 'POST' });
      setSettings(result);
      setDraft(null);
      setNotice('Reddit disconnected. Scheduled posting is now off.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to disconnect Reddit.');
    } finally {
      setBusy(false);
    }
  }

  const canManage = Boolean(adminKey.trim()) && hasSavedKey;

  return (
    <main id="main" className="page-main reddit-automation-page" tabIndex={-1}>
      <a className="reddit-back-link" href="/"><ArrowLeft size={16} /> Back to ECO</a>
      <header className="reddit-page-heading">
        <span className="eyebrow">ECO · REDDIT CONNECTOR</span>
        <h1><span className="gradient-text">Reddit Agent</span> Scheduler</h1>
        <p>Connect your Reddit account, preview AI-written posts, and optionally schedule one original post per day.</p>
      </header>

      {!API_URL && (
        <section className="reddit-alert" role="alert">
          Set the GitHub Actions variable <code>VITE_REDDIT_WORKER_URL</code> to the deployed Worker URL, then rebuild the Pages site.
        </section>
      )}
      {notice && <p className="reddit-notice" role="status"><CheckCircle2 size={17} />{notice}</p>}
      {error && <p className="reddit-alert" role="alert">{error}</p>}

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <KeyRound size={20} />
          <div><h2>Secure setup key</h2><p>Enter the Worker’s <code>REDDIT_ADMIN_TOKEN</code>. It stays in this browser tab and is not included in the website build.</p></div>
        </div>
        <div className="reddit-key-row">
          <label className="reddit-field">
            <span>Worker admin key</span>
            <input autoComplete="off" type="password" value={adminKey} onChange={(event) => setAdminKey(event.target.value)} />
          </label>
          <button className="secondary-button" type="button" onClick={saveAdminKey} disabled={!API_URL || busy}>
            <Save size={16} /> Save key
          </button>
        </div>
        {canManage && <p className="reddit-status-line">Worker access key is set for this tab.</p>}
      </section>

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <Bot size={20} />
          <div>
            <h2>Reddit account</h2>
            <p>{settings.connected ? `Connected as u/${settings.username}.` : 'Authorize only the identity and submit permissions required for your posts.'}</p>
          </div>
        </div>
        <div className="reddit-action-row">
          <button className="primary-button" type="button" onClick={connectReddit} disabled={!canManage || busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <ExternalLink size={16} />}
            {settings.connected ? 'Reconnect Reddit' : 'Connect Reddit'}
          </button>
          <button className="secondary-button" type="button" onClick={() => void loadSettings(adminKey.trim())} disabled={!canManage || busy}>
            Refresh status
          </button>
          {settings.connected && (
            <button className="secondary-button" type="button" onClick={disconnectReddit} disabled={busy}>
              <LogOut size={16} /> Disconnect
            </button>
          )}
        </div>
      </section>

      <section className="reddit-card">
        <div className="reddit-card-heading">
          <Sparkles size={20} />
          <div><h2>Daily post settings</h2><p>Default time is 09:00 in Beni Mellal’s Morocco timezone. Publishing starts only after you connect and enable it here.</p></div>
        </div>
        <form className="reddit-settings-form" onSubmit={saveSettings}>
          <label className="reddit-field">
            <span>Subreddit</span>
            <input value={settings.subreddit} onChange={(event) => setSettings({ ...settings, subreddit: event.target.value })} placeholder="technology (without r/)" maxLength={23} />
            <small>Choose a community where your Reddit account is allowed to post.</small>
          </label>
          <label className="reddit-field">
            <span>Daily post time · Africa/Casablanca</span>
            <input type="time" step={900} value={settings.time} onChange={(event) => setSettings({ ...settings, time: event.target.value })} />
            <small>Runs on 15-minute boundaries to follow Morocco local time.</small>
          </label>
          <label className="reddit-field">
            <span>Agent instructions</span>
            <textarea rows={5} value={settings.prompt} onChange={(event) => setSettings({ ...settings, prompt: event.target.value })} maxLength={3000} />
            <small>Workers AI uses this editable prompt to draft original text posts. Previews never publish.</small>
          </label>
          <label className="reddit-toggle">
            <input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />
            <span><strong>Automatically publish one post each day</strong><small>Keep this off until the account, subreddit, prompt, and preview are correct.</small></span>
          </label>
          <div className="reddit-action-row">
            <button className="primary-button" type="submit" disabled={!canManage || busy}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />} Save settings
            </button>
            <button className="secondary-button" type="button" onClick={generatePreview} disabled={!canManage || busy}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />} Generate preview
            </button>
          </div>
        </form>
      </section>

      {draft && (
        <section className="reddit-card reddit-preview" aria-live="polite">
          <p className="eyebrow">PREVIEW · NOT PUBLISHED</p>
          <h2>{draft.title}</h2>
          <p>{draft.selftext}</p>
        </section>
      )}

      <section className="reddit-card reddit-status-card">
        <h2>Automation status</h2>
        {!canManage && <p>Enter and save the Worker admin key to load status.</p>}
        {canManage && !loaded && <p>Loading status…</p>}
        {loaded && (
          <>
            <p><strong>Reddit:</strong> {settings.connected ? `Connected as u/${settings.username}` : 'Not connected'}</p>
            <p><strong>Daily posting:</strong> {settings.enabled ? `On · ${settings.time} ${settings.timeZone} · r/${settings.subreddit}` : 'Off'}</p>
            <p><strong>Last result:</strong> {settings.lastMessage ?? settings.lastStatus}</p>
            {settings.lastPostUrl && <a href={settings.lastPostUrl} target="_blank" rel="noreferrer">Open most recent post <ExternalLink size={14} /></a>}
          </>
        )}
      </section>

      <p className="reddit-legal-note">
        Reddit API access and community rules apply. This page never stores Reddit credentials in its static files; the Worker encrypts the refresh token. You are responsible for reviewing AI drafts and complying with Reddit’s policies.
      </p>
    </main>
  );
}
