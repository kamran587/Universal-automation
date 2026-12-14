import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bug,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  Terminal,
  Video,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import type {
  FlowSpec,
  LogEntry,
  RunRecord,
  TestResultItem,
  UrlAuditReport,
} from './types';

function formatDuration(ms: number) {
  if (!ms || ms < 1000) return `${ms || 0}ms`;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const mins = Math.floor(secs / 60);
  const rem = Math.round(secs % 60);
  return `${mins}m ${rem}s`;
}

function formatTime(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

function StatusBadge({ status }: { status?: string }) {
  const s = status || 'idle';
  if (s === 'passed') {
    return (
      <span className="badge badge-passed">
        <CheckCircle2 size={12} /> Passed
      </span>
    );
  }
  if (s === 'failed' || s === 'timedOut') {
    return (
      <span className="badge badge-failed">
        <XCircle size={12} /> {s === 'timedOut' ? 'Timed Out' : 'Failed'}
      </span>
    );
  }
  if (s === 'skipped' || s === 'bugs-found') {
    return (
      <span className="badge badge-skipped">
        <AlertTriangle size={12} /> {s === 'bugs-found' ? 'Bugs Found' : 'Skipped'}
      </span>
    );
  }
  if (s === 'blocked') {
    return (
      <span className="badge badge-failed">
        <ShieldAlert size={12} /> Bot Gate
      </span>
    );
  }
  if (s === 'running') {
    return (
      <span className="badge badge-running">
        <Loader2 size={12} className="spin" /> Running
      </span>
    );
  }
  return <span className="badge badge-idle">Not Run</span>;
}

export default function App() {
  const [flows, setFlows] = useState<FlowSpec[]>([]);
  const [universalFlows, setUniversalFlows] = useState<FlowSpec[]>([]);
  const [targetWebsite, setTargetWebsite] = useState('https://www.perfumania.com');
  const [searchQuery, setSearchQuery] = useState('');
  const [flowMode, setFlowMode] = useState<'perfumania' | 'universal'>('perfumania');
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [activeTarget, setActiveTarget] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [headed, setHeaded] = useState(false);
  const [tab, setTab] = useState<'runner' | 'scanner' | 'results' | 'history'>('runner');
  const [resultFilter, setResultFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // URL Bug Scanner state
  const [urlsInput, setUrlsInput] = useState(
    'https://perfumania.com/\nhttps://perfumania.com/collections/womens-perfume\nhttps://perfumania.com/products/versace-bright-crystal-perfume-eau-de-toilette-for-women',
  );
  const [audits, setAudits] = useState<UrlAuditReport[]>([]);
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [checkMobile, setCheckMobile] = useState(true);
  const [checkLinks, setCheckLinks] = useState(true);
  const [runFunctionalProbes, setRunFunctionalProbes] = useState(true);
  const [includeThirdParty, setIncludeThirdParty] = useState(false);
  const [sevFilter, setSevFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');

  const logEndRef = useRef<HTMLDivElement | null>(null);

  const fetchInitialData = useCallback(async () => {
    try {
      const [flowsRes, runsRes, auditsRes] = await Promise.all([
        fetch('/api/flows'),
        fetch('/api/runs'),
        fetch('/api/audit-urls'),
      ]);
      if (flowsRes.ok) {
        const fData = await flowsRes.json();
        setFlows(fData.flows || []);
        setUniversalFlows(fData.universalFlows || []);
      }
      if (runsRes.ok) {
        const rData = await runsRes.json();
        setRuns(rData.runs || []);
        setIsRunning(Boolean(rData.isRunning));
        if (rData.activeLogs?.length) {
          setLogs(rData.activeLogs);
        }
        if (rData.runs?.length) {
          setSelectedRunId((prev) => prev || rData.runs[0].id);
        }
      }
      if (auditsRes.ok) {
        const aData = await auditsRes.json();
        setAudits(aData.audits || []);
        if (aData.audits?.length) {
          setSelectedAuditId((prev) => prev || aData.audits[0].id);
        }
      }
      setErrorBanner(null);
    } catch {
      setErrorBanner('Cannot reach Runner API on http://localhost:4100. Make sure `npm run dev` is running.');
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    const es = new EventSource('/api/stream');

    es.addEventListener('state', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      setIsRunning(Boolean(data.isRunning));
      if (data.activeRun) {
        setActiveTarget(data.activeRun.target);
        if (data.activeRun.logs) setLogs(data.activeRun.logs);
      }
    });

    es.addEventListener('start', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      setIsRunning(true);
      setActiveTarget(data.target);
      setLogs([
        {
          ts: data.startedAt,
          stream: 'stdout',
          line: `▶ Started Playwright run (${data.target}) [${data.headed ? 'Headed' : 'Headless'}]`,
        },
      ]);
    });

    es.addEventListener('log', (ev) => {
      const entry: LogEntry = JSON.parse((ev as MessageEvent).data);
      setLogs((prev) => [...prev.slice(-800), entry]);
    });

    es.addEventListener('done', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      setIsRunning(false);
      setActiveTarget(null);
      if (data.run) {
        setRuns((prev) => [data.run, ...prev.filter((r) => r.id !== data.run.id)]);
        setSelectedRunId(data.run.id);
      } else if (data.audit) {
        setAudits((prev) => [data.audit, ...prev.filter((a) => a.id !== data.audit.id)]);
        setSelectedAuditId(data.audit.id);
      } else {
        fetchInitialData();
      }
    });

    return () => es.close();
  }, [fetchInitialData]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const selectedRun = useMemo(() => {
    return runs.find((r) => r.id === selectedRunId) || runs[0] || null;
  }, [runs, selectedRunId]);

  const selectedAudit = useMemo(() => {
    return audits.find((a) => a.id === selectedAuditId) || audits[0] || null;
  }, [audits, selectedAuditId]);

  // Map latest known test status across runs by file+title
  const latestTestStatusMap = useMemo(() => {
    const map = new Map<string, TestResultItem>();
    for (let i = runs.length - 1; i >= 0; i--) {
      for (const t of runs[i].tests || []) {
        map.set(`${t.file}::${t.title}`, t);
        map.set(t.title, t);
      }
    }
    return map;
  }, [runs]);

  const handleTargetWebsiteChange = (val: string) => {
    setTargetWebsite(val);
    const isPerf = /perfumania\.com/i.test(val);
    if (!isPerf && val.trim().length > 0) {
      setFlowMode('universal');
    }
  };

  const activeFlows = flowMode === 'universal' ? universalFlows : flows;

  const triggerRun = async (spec?: string, grep?: string) => {
    setErrorBanner(null);
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spec,
          grep,
          headed,
          targetUrl: targetWebsite.trim() || 'https://www.perfumania.com',
          searchQuery: searchQuery.trim() || undefined,
          mode: flowMode,
        }),
      });
      if (!res.ok) {
        const rawText = await res.text().catch(() => '');
        let parsedErr: { error?: string } = {};
        try {
          parsedErr = JSON.parse(rawText);
        } catch {
          // non-JSON
        }
        setErrorBanner(parsedErr.error || `Failed to start test run (HTTP ${res.status}).`);
      }
    } catch {
      setErrorBanner('Failed to connect to Runner API.');
    }
  };

  const stopRun = async () => {
    await fetch('/api/stop', { method: 'POST' }).catch(() => {});
  };

  const triggerUrlAudit = async () => {
    setErrorBanner(null);
    const urls = urlsInput
      .split(/[\n\r\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (urls.length === 0) {
      setErrorBanner('Paste at least one website page URL to scan.');
      return;
    }

    try {
      const res = await fetch('/api/audit-urls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urls,
          options: {
            checkMobile,
            checkLinks,
            runFunctionalProbes,
            includeThirdParty,
            headed,
          },
        }),
      });
      if (!res.ok) {
        const rawText = await res.text().catch(() => '');
        let parsedErr: { error?: string } = {};
        try {
          parsedErr = JSON.parse(rawText);
        } catch {
          // non-JSON response (e.g. stale server 404 or proxy 500)
        }
        if (res.status === 404) {
          setErrorBanner(
            'Runner API on port 4100 does not have /api/audit-urls loaded (stale server process). Please stop and restart `npm run dev` in your terminal.',
          );
        } else {
          setErrorBanner(
            parsedErr.error || `Failed to start URL audit (HTTP ${res.status}). Make sure \`npm run dev\` is running.`,
          );
        }
      }
    } catch {
      setErrorBanner('Failed to connect to Runner API on http://localhost:4100.');
    }
  };

  const appendPresetUrl = (url: string) => {
    setUrlsInput((prev) => {
      const lines = prev
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.includes(url)) return prev;
      return [...lines, url].join('\n');
    });
  };

  const summary = selectedRun?.summary || { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 };
  const passRate = summary.total > 0 ? Math.round((summary.passed / summary.total) * 100) : 0;

  const filteredTests = useMemo(() => {
    const list = selectedRun?.tests || [];
    if (resultFilter === 'passed') return list.filter((t) => t.status === 'passed');
    if (resultFilter === 'failed') return list.filter((t) => t.status === 'failed' || t.status === 'timedOut');
    return list;
  }, [selectedRun, resultFilter]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <FlaskConical size={22} color="#fff" />
          </div>
          <div>
            <h1>Universal E2E QA Automation</h1>
            <p>
              Playwright Happy-Flow Suite (Any Website) &bull; URL Bug Scanner &amp; Live Dashboard
            </p>
          </div>
        </div>

        <div className="controls">
          <StatusBadge status={isRunning ? 'running' : selectedRun ? (summary.failed > 0 ? 'failed' : 'passed') : 'idle'} />

          <label className="toggle-pill" title="Run Chromium visibly on desktop">
            <input
              type="checkbox"
              checked={headed}
              onChange={(e) => setHeaded(e.target.checked)}
              disabled={isRunning}
            />
            Headed Browser
          </label>

          {selectedRun?.hasHtmlReport && (
            <a
              className="btn"
              href="/playwright-report/index.html"
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={15} /> HTML Report
            </a>
          )}

          <button className="btn" onClick={fetchInitialData} title="Refresh flows & history">
            <RefreshCw size={15} />
          </button>

          {isRunning ? (
            <button className="btn btn-danger" onClick={stopRun}>
              <Square size={15} /> Stop Run
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => triggerRun()}>
              <Play size={15} /> Run All Happy Flows
            </button>
          )}
        </div>
      </header>

      {errorBanner && (
        <div className="error-box" style={{ marginBottom: 18 }}>
          {errorBanner}
        </div>
      )}

      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Pass Rate</span>
            <Activity size={15} />
          </div>
          <div className="kpi-value" style={{ color: passRate >= 80 ? '#34d399' : summary.total ? '#f87171' : 'var(--text)' }}>
            {summary.total ? `${passRate}%` : '—'}
          </div>
          <div className="kpi-sub">
            {summary.total ? `${summary.passed} of ${summary.total} tests passed` : `${activeFlows.reduce((a, f) => a + f.tests.length, 0)} tests configured`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Passed</span>
            <CheckCircle2 size={15} color="#34d399" />
          </div>
          <div className="kpi-value" style={{ color: '#34d399' }}>
            {summary.passed}
          </div>
          <div className="kpi-sub">Target: {selectedRun?.target || 'No runs yet'}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Failed / Timed Out</span>
            <XCircle size={15} color="#f87171" />
          </div>
          <div className="kpi-value" style={{ color: summary.failed > 0 ? '#f87171' : 'var(--text)' }}>
            {summary.failed}
          </div>
          <div className="kpi-sub">{summary.skipped} skipped</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Last Run Duration</span>
            <Clock size={15} />
          </div>
          <div className="kpi-value">
            {selectedRun ? formatDuration(selectedRun.durationMs) : '—'}
          </div>
          <div className="kpi-sub">{selectedRun ? formatTime(selectedRun.finishedAt) : 'Click Run All Happy Flows'}</div>
        </div>
      </section>

      <nav className="tabs">
        <button className={`tab-btn ${tab === 'runner' ? 'active' : ''}`} onClick={() => setTab('runner')}>
          <Layers size={15} /> Happy Flows &amp; Runner ({activeFlows.length})
        </button>
        <button className={`tab-btn ${tab === 'scanner' ? 'active' : ''}`} onClick={() => setTab('scanner')}>
          <Globe size={15} /> URL Bug Scanner (Paste Links)
        </button>
        <button className={`tab-btn ${tab === 'results' ? 'active' : ''}`} onClick={() => setTab('results')}>
          <FileText size={15} /> Test Results &amp; Artifacts ({selectedRun?.tests.length || 0})
        </button>
        <button className={`tab-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <History size={15} /> Run History ({runs.length})
        </button>
      </nav>

      {tab === 'runner' && (
        <div>
          <div className="target-bar">
            <div className="field-group" style={{ flex: '2 1 340px' }}>
              <label className="field-label">Target Website URL (Run Happy Flows on Any Site)</label>
              <input
                type="url"
                className="text-input"
                value={targetWebsite}
                onChange={(e) => handleTargetWebsiteChange(e.target.value)}
                placeholder="https://example.com"
                disabled={isRunning}
              />
            </div>
            <div className="field-group" style={{ flex: '1 1 180px' }}>
              <label className="field-label">Search Keyword (Optional)</label>
              <input
                type="text"
                className="text-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Auto-detected if blank"
                disabled={isRunning}
              />
            </div>
            <div className="field-group" style={{ flex: '0 0 auto' }}>
              <label className="field-label">Flow Suite Mode</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`btn btn-sm ${flowMode === 'universal' ? 'btn-primary' : ''}`}
                  onClick={() => setFlowMode('universal')}
                  disabled={isRunning}
                >
                  Universal (Any Website)
                </button>
                <button
                  className={`btn btn-sm ${flowMode === 'perfumania' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setFlowMode('perfumania');
                    if (!/perfumania\.com/i.test(targetWebsite)) {
                      setTargetWebsite('https://www.perfumania.com');
                    }
                  }}
                  disabled={isRunning}
                >
                  Perfumania Store
                </button>
              </div>
            </div>
          </div>

          <div className="main-grid">
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Layers size={17} />{' '}
                  {flowMode === 'universal'
                    ? 'Universal Happy-Flow Scenarios'
                    : 'Perfumania Happy-Flow Suites'}
                </h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {activeFlows.reduce((acc, f) => acc + f.tests.length, 0)} scenarios &bull; Target:{' '}
                  {(() => {
                    try {
                      return new URL(
                        /^https?:\/\//i.test(targetWebsite) ? targetWebsite : `https://${targetWebsite}`,
                      ).hostname;
                    } catch {
                      return targetWebsite || 'perfumania.com';
                    }
                  })()}
                </span>
              </div>
              <div className="panel-body">
                <div className="flow-list">
                  {activeFlows.map((flow) => {
                  const flowStatuses = flow.tests.map(
                    (t) => latestTestStatusMap.get(`${flow.file}::${t}`)?.status || latestTestStatusMap.get(t)?.status,
                  );
                  const hasFail = flowStatuses.some((s) => s === 'failed' || s === 'timedOut');
                  const allPass = flowStatuses.length > 0 && flowStatuses.every((s) => s === 'passed');
                  const suiteStatus = hasFail ? 'failed' : allPass ? 'passed' : 'idle';

                  return (
                    <div key={flow.file} className="flow-card">
                      <div className="flow-head">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <h3 className="flow-title">{flow.title}</h3>
                            <StatusBadge status={suiteStatus} />
                          </div>
                          <p className="flow-desc">{flow.description}</p>
                        </div>
                        <button
                          className="btn btn-sm"
                          disabled={isRunning}
                          onClick={() => triggerRun(flow.file)}
                        >
                          <Play size={12} /> Run Suite
                        </button>
                      </div>

                      <div className="flow-tests">
                        {flow.tests.map((testName) => {
                          const res =
                            latestTestStatusMap.get(`${flow.file}::${testName}`) ||
                            latestTestStatusMap.get(testName);
                          return (
                            <div key={testName} className="test-row">
                              <div className="test-row-left">
                                <StatusBadge status={res?.status} />
                                <span className="test-name" title={testName}>
                                  {testName}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                {res && (
                                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                    {formatDuration(res.durationMs)}
                                  </span>
                                )}
                                <button
                                  className="btn btn-sm"
                                  disabled={isRunning}
                                  onClick={() => triggerRun(flow.file, testName)}
                                  title="Run this scenario only"
                                >
                                  <Play size={11} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Terminal size={17} /> Live Execution Console
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {isRunning && (
                  <span style={{ fontSize: '0.78rem', color: '#60a5fa' }}>
                    Running: {activeTarget}
                  </span>
                )}
                <button className="btn btn-sm" onClick={() => setLogs([])}>
                  Clear
                </button>
              </div>
            </div>
            <div className="panel-body">
              <div className="terminal">
                {logs.length === 0 ? (
                  <span style={{ color: 'var(--text-muted)' }}>
                    Ready. Trigger any happy flow or click &ldquo;Run All Happy Flows&rdquo; to stream Playwright logs in real time.
                  </span>
                ) : (
                  logs.map((entry, idx) => (
                    <div
                      key={`${entry.ts}-${idx}`}
                      className={entry.stream === 'stderr' ? 'log-stderr' : ''}
                    >
                      {entry.line}
                    </div>
                  ))
                )}
                <div ref={logEndRef} />
              </div>

              {selectedRun && (
                <div style={{ marginTop: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ fontSize: '0.88rem' }}>
                      Latest Run Snapshot ({selectedRun.target})
                    </strong>
                    <button
                      className="btn btn-sm"
                      onClick={() => setTab('results')}
                    >
                      Inspect Details
                    </button>
                  </div>
                  <div className="flow-tests">
                    {selectedRun.tests.slice(0, 6).map((t) => (
                      <div key={t.id} className="test-row">
                        <div className="test-row-left">
                          <StatusBadge status={t.status} />
                          <span className="test-name">{t.title}</span>
                        </div>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {formatDuration(t.durationMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'scanner' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="main-grid">
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Globe size={17} /> Attach Website Page Links for End-to-End Bug Audit
                </h2>
                <button className="btn btn-sm" onClick={() => setUrlsInput('')} disabled={isRunning}>
                  Clear Links
                </button>
              </div>
              <div className="panel-body">
                <p style={{ margin: '0 0 10px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Paste one or more page URLs (one per line). Playwright will inspect every attached page for
                  functional failures, UI/layout bugs, element overlaps, broken images/links, console errors, and API failures.
                </p>

                <textarea
                  className="url-textarea"
                  value={urlsInput}
                  onChange={(e) => setUrlsInput(e.target.value)}
                  placeholder="https://perfumania.com/&#10;https://perfumania.com/collections/womens-perfume"
                  disabled={isRunning}
                />

                <div className="preset-row">
                  <button className="preset-chip" onClick={() => appendPresetUrl('https://perfumania.com/')}>
                    + Homepage
                  </button>
                  <button
                    className="preset-chip"
                    onClick={() => appendPresetUrl('https://perfumania.com/collections/womens-perfume')}
                  >
                    + Women&apos;s Collection
                  </button>
                  <button
                    className="preset-chip"
                    onClick={() => appendPresetUrl('https://perfumania.com/search?q=Versace')}
                  >
                    + Search Results
                  </button>
                  <button
                    className="preset-chip"
                    onClick={() =>
                      appendPresetUrl(
                        'https://perfumania.com/products/versace-bright-crystal-perfume-eau-de-toilette-for-women',
                      )
                    }
                  >
                    + Bright Crystal PDP
                  </button>
                  <button
                    className="preset-chip"
                    onClick={() => appendPresetUrl('https://perfumania.com/pages/store-locator')}
                  >
                    + Store Locator
                  </button>
                  <button
                    className="preset-chip"
                    onClick={() => appendPresetUrl('https://perfumania.com/pages/gift-card')}
                  >
                    + e-Gift Card
                  </button>
                </div>

                <div className="options-row">
                  <label className="toggle-pill">
                    <input
                      type="checkbox"
                      checked={runFunctionalProbes}
                      onChange={(e) => setRunFunctionalProbes(e.target.checked)}
                      disabled={isRunning}
                    />
                    Functional E2E Probes
                  </label>
                  <label className="toggle-pill">
                    <input
                      type="checkbox"
                      checked={checkMobile}
                      onChange={(e) => setCheckMobile(e.target.checked)}
                      disabled={isRunning}
                    />
                    Desktop + Mobile UI
                  </label>
                  <label className="toggle-pill">
                    <input
                      type="checkbox"
                      checked={checkLinks}
                      onChange={(e) => setCheckLinks(e.target.checked)}
                      disabled={isRunning}
                    />
                    Broken Link Check
                  </label>
                  <label className="toggle-pill">
                    <input
                      type="checkbox"
                      checked={includeThirdParty}
                      onChange={(e) => setIncludeThirdParty(e.target.checked)}
                      disabled={isRunning}
                    />
                    Include 3rd-Party Errors
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {isRunning ? (
                    <button className="btn btn-danger" onClick={stopRun}>
                      <Square size={15} /> Stop Audit
                    </button>
                  ) : (
                    <button className="btn btn-primary" onClick={triggerUrlAudit}>
                      <Bug size={15} /> Run Full Page E2E Audit
                    </button>
                  )}
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {urlsInput.split(/[\n\r\s]+/).filter((s) => s.trim()).length} link(s) queued (max 15)
                  </span>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Terminal size={17} /> Live Audit Console
                </h2>
                <button className="btn btn-sm" onClick={() => setLogs([])}>
                  Clear
                </button>
              </div>
              <div className="panel-body">
                <div className="terminal" style={{ height: 290 }}>
                  {logs.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>
                      Paste one or more links on the left and click &ldquo;Run Full Page E2E Audit&rdquo; to inspect
                      functional, UI, console, and API issues in real time.
                    </span>
                  ) : (
                    logs.map((entry, idx) => (
                      <div
                        key={`${entry.ts}-${idx}`}
                        className={entry.stream === 'stderr' ? 'log-stderr' : ''}
                      >
                        {entry.line}
                      </div>
                    ))
                  )}
                  <div ref={logEndRef} />
                </div>
              </div>
            </section>
          </div>

          {selectedAudit && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <Bug size={17} /> Page Audit Report &mdash; Avg Score: {selectedAudit.summary.avgScore}/100 (
                    {selectedAudit.summary.totalIssues} bug{selectedAudit.summary.totalIssues === 1 ? '' : 's'} across{' '}
                    {selectedAudit.summary.totalUrls} page{selectedAudit.summary.totalUrls === 1 ? '' : 's'})
                  </h2>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {formatTime(selectedAudit.finishedAt)} &bull; Critical: {selectedAudit.summary.criticalCount} &bull;
                    High: {selectedAudit.summary.highCount}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {audits.length > 1 && (
                    <select
                      className="btn btn-sm"
                      value={selectedAudit.id}
                      onChange={(e) => setSelectedAuditId(e.target.value)}
                    >
                      {audits.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatTime(a.startedAt)} ({a.summary.totalUrls} URLs, {a.summary.totalIssues} issues)
                        </option>
                      ))}
                    </select>
                  )}
                  {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
                    <button
                      key={sev}
                      className={`btn btn-sm ${sevFilter === sev ? 'btn-primary' : ''}`}
                      onClick={() => setSevFilter(sev)}
                    >
                      {sev.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel-body">
                {selectedAudit.pages.map((pg, idx) => {
                  const scoreCls =
                    pg.healthScore >= 85 ? 'score-good' : pg.healthScore >= 60 ? 'score-warn' : 'score-bad';
                  const visibleIssues =
                    sevFilter === 'all' ? pg.issues : pg.issues.filter((i) => i.severity === sevFilter);

                  return (
                    <div key={`${pg.url}-${idx}`} className="audit-page-card">
                      <div className="audit-page-head">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1rem' }}>{pg.pageTitle || pg.url}</strong>
                            <StatusBadge status={pg.status} />
                            <span className="badge badge-idle">{pg.pageType}</span>
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 5 }}>
                            <a href={pg.finalUrl} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>
                              {pg.finalUrl}
                            </a>{' '}
                            &bull; Load: {formatDuration(pg.loadTimeMs)} &bull; Links checked: {pg.linksChecked}
                          </div>
                          {pg.actionsRun.length > 0 && (
                            <div style={{ fontSize: '0.78rem', color: '#93c5fd', marginTop: 4 }}>
                              E2E Probes: {pg.actionsRun.join(' • ')}
                            </div>
                          )}
                          {pg.blockedReason && (
                            <div className="error-box">
                              Bot verification challenge encountered: {pg.blockedReason}
                            </div>
                          )}
                        </div>
                        <div className={`score-pill ${scoreCls}`}>Health {pg.healthScore}/100</div>
                      </div>

                      <div className="category-grid">
                        {Object.entries(pg.byCategory).map(([cat, count]) => (
                          <span key={cat} className={`category-pill ${count > 0 ? 'has-bugs' : ''}`}>
                            {cat}: <strong>{count}</strong>
                          </span>
                        ))}
                      </div>

                      {visibleIssues.length === 0 ? (
                        <p style={{ margin: '10px 0 0', fontSize: '0.84rem', color: '#34d399' }}>
                          No {sevFilter === 'all' ? '' : `${sevFilter} `}issues detected on this page.
                        </p>
                      ) : (
                        <div className="issue-list">
                          {visibleIssues.map((issue, iIdx) => (
                            <div key={iIdx} className="issue-item">
                              <div className="issue-meta">
                                <span className={`badge sev-${issue.severity}`}>{issue.severity}</span>
                                <span className="badge badge-idle">{issue.category}</span>
                                {issue.viewport && <span className="badge badge-idle">{issue.viewport}</span>}
                                <strong style={{ fontSize: '0.86rem' }}>{issue.message}</strong>
                              </div>
                              {issue.detail && (
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                                  {issue.detail}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {(pg.desktopScreenshotUrl || pg.mobileScreenshotUrl) && (
                        <div className="shots-row">
                          {pg.desktopScreenshotUrl && (
                            <div
                              className="shot-thumb"
                              onClick={() => setPreviewImg(pg.desktopScreenshotUrl)}
                            >
                              <img src={pg.desktopScreenshotUrl} alt={`Desktop screenshot of ${pg.url}`} />
                              <div className="shot-caption">
                                <span>Desktop (1440×900)</span>
                                <ImageIcon size={12} />
                              </div>
                            </div>
                          )}
                          {pg.mobileScreenshotUrl && (
                            <div
                              className="shot-thumb"
                              onClick={() => setPreviewImg(pg.mobileScreenshotUrl)}
                            >
                              <img src={pg.mobileScreenshotUrl} alt={`Mobile screenshot of ${pg.url}`} />
                              <div className="shot-caption">
                                <span>Mobile (390×844)</span>
                                <ImageIcon size={12} />
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'results' && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <FileText size={17} /> Run Results &mdash; {selectedRun?.target || 'None'}
            </h2>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['all', 'passed', 'failed'] as const).map((f) => (
                <button
                  key={f}
                  className={`btn btn-sm ${resultFilter === f ? 'btn-primary' : ''}`}
                  onClick={() => setResultFilter(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="panel-body">
            {!selectedRun ? (
              <p style={{ color: 'var(--text-muted)' }}>No test runs recorded yet.</p>
            ) : (
              <table className="results-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Suite</th>
                    <th>Scenario</th>
                    <th>Duration</th>
                    <th>Artifacts</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTests.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{t.suite}</td>
                      <td>
                        <div>{t.title}</div>
                        {t.error && <div className="error-box">{t.error}</div>}
                      </td>
                      <td>{formatDuration(t.durationMs)}</td>
                      <td>
                        <div className="artifact-links">
                          {t.attachments
                            .filter((a) => a.url)
                            .map((att, idx) =>
                              att.contentType.startsWith('image/') ? (
                                <button
                                  key={idx}
                                  className="artifact-chip"
                                  onClick={() => setPreviewImg(att.url)}
                                >
                                  <ImageIcon size={12} /> {att.name}
                                </button>
                              ) : (
                                <a
                                  key={idx}
                                  className="artifact-chip"
                                  href={att.url!}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {att.contentType.includes('video') ? (
                                    <Video size={12} />
                                  ) : (
                                    <FileText size={12} />
                                  )}
                                  {att.name}
                                </a>
                              ),
                            )}
                          {t.attachments.filter((a) => a.url).length === 0 && (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {tab === 'history' && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <History size={17} /> Execution History
            </h2>
          </div>
          <div className="panel-body">
            {runs.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No historical runs yet.</p>
            ) : (
              <div className="flow-list">
                {runs.map((run) => (
                  <div
                    key={run.id}
                    className={`history-item ${selectedRun?.id === run.id ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedRunId(run.id);
                      setTab('results');
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong>{run.target}</strong>
                        <StatusBadge status={run.summary.failed > 0 ? 'failed' : 'passed'} />
                        <span className="badge badge-idle">
                          {run.headed ? 'Headed' : 'Headless'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        {formatTime(run.startedAt)} &bull; {formatDuration(run.durationMs)}
                        {run.targetUrl ? ` • ${run.targetUrl}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: '0.85rem' }}>
                      <span style={{ color: '#34d399' }}>{run.summary.passed} passed</span>
                      <span style={{ color: run.summary.failed ? '#f87171' : 'var(--text-muted)' }}>
                        {run.summary.failed} failed
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 50,
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              padding: 16,
              maxWidth: '90vw',
              maxHeight: '90vh',
              overflow: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong>Screenshot Preview</strong>
              <button className="btn btn-sm" onClick={() => setPreviewImg(null)}>
                Close
              </button>
            </div>
            <img
              src={previewImg}
              alt="Test failure screenshot"
              style={{ maxWidth: '100%', maxHeight: '78vh', borderRadius: 8 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
