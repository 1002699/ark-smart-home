import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Activity, Award, BellRing, Clock3, Cpu, Heart, Lightbulb, Lock,
  ShieldCheck, Sparkles, Thermometer, Users, Wifi, Wind, Zap,
} from 'lucide-react';
import { useHAConnection } from './ha-bridge';

const DEMO = {
  'sensor.oura_alpha_heart_rate': 68,
  'sensor.oura_alpha_temp': 98.6,
  'sensor.oura_alpha_stress': 32,
  'sensor.watch_beta_heart_rate': 72,
  'sensor.watch_beta_temp': 98.4,
  'sensor.watch_beta_stress': 45,
  'sensor.living_room_current_temp': 71.5,
  'input_number.living_room_hvac_target_temp': 70,
  'input_select.living_room_hvac_mode': 'cool',
  'input_number.living_room_light_brightness': 204,
  'input_number.living_room_light_color_temp': 370,
  'input_number.bedroom_light_brightness': 128,
  'sensor.solar_array_power': 2.1,
  'sensor.home_battery_level': 84,
  'sensor.grid_draw_power': 0,
};

const numberValue = (states, entity, fallback) => {
  const value = Number(states[entity]?.state);
  return Number.isFinite(value) ? value : fallback;
};

const textValue = (states, entity, fallback) => states[entity]?.state || fallback;

function Slider({ label, min, max, step = 1, value, onChange, suffix = '', decimals = 0 }) {
  return (
    <div className="slider-row">
      <label>{label}</label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="val">{Number(value).toFixed(decimals)}{suffix}</span>
    </div>
  );
}

export default function App() {
  const { states, connected, error, callService, fetchRecommendation } = useHAConnection();
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [recommendation, setRecommendation] = useState('ARK is calibrating to resident biosignals...');
  const [optimistic, setOptimistic] = useState({});
  const timers = useRef({});

  const view = useMemo(() => {
    const base = connected ? { ...states } : {};
    for (const [id, val] of Object.entries(optimistic)) {
      base[id] = { state: String(val), attributes: base[id]?.attributes || {} };
    }
    return base;
  }, [connected, states, optimistic]);

  const liveStates = view;

  const occupants = [
    {
      id: 'oura', name: 'Alpha', device: 'Oura Ring',
      hr: numberValue(liveStates, 'sensor.oura_alpha_heart_rate', 68),
      temp: numberValue(liveStates, 'sensor.oura_alpha_temp', 98.6),
      stress: numberValue(liveStates, 'sensor.oura_alpha_stress', 32),
    },
    {
      id: 'watch', name: 'Beta', device: 'Watch',
      hr: numberValue(liveStates, 'sensor.watch_beta_heart_rate', 72),
      temp: numberValue(liveStates, 'sensor.watch_beta_temp', 98.4),
      stress: numberValue(liveStates, 'sensor.watch_beta_stress', 45),
    },
  ];

  const environment = {
    currentTemp: numberValue(liveStates, 'sensor.living_room_current_temp', 71.5),
    targetTemp: numberValue(liveStates, 'input_number.living_room_hvac_target_temp', 70),
    mode: textValue(liveStates, 'input_select.living_room_hvac_mode', 'cool'),
    brightness: numberValue(liveStates, 'input_number.living_room_light_brightness', 204),
    colorTemp: numberValue(liveStates, 'input_number.living_room_light_color_temp', 370),
    bedroomBrightness: numberValue(liveStates, 'input_number.bedroom_light_brightness', 128),
  };

  const energy = {
    solar: numberValue(liveStates, 'sensor.solar_array_power', 2.1),
    battery: numberValue(liveStates, 'sensor.home_battery_level', 84),
    grid: numberValue(liveStates, 'sensor.grid_draw_power', 0),
  };

  const avgStress = Math.round(occupants.reduce((s, c) => s + c.stress, 0) / occupants.length);
  const avgHr = Math.round(occupants.reduce((s, c) => s + c.hr, 0) / occupants.length);
  const modeColor = environment.mode === 'cool' ? '#7dd3fc' : environment.mode === 'heat' ? '#fdba74' : '#fef08a';
  const modeLabel = environment.mode === 'cool' ? 'Cooling' : environment.mode === 'heat' ? 'Heating' : environment.mode === 'off' ? 'Off' : 'Balanced';
  const brightnessPercent = Math.round((environment.brightness / 255) * 100);

  const runAction = async (label, action) => {
    setBusy(true);
    setActionMessage('');
    try {
      await action();
      setActionMessage(`${label} executed.`);
    } catch (err) {
      setActionMessage(err.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const pressButton = (entityId, label) => runAction(label, () => callService('input_button', 'press', entityId));

  const sendSensor = async (entityId, value) => {
    const res = await fetch('/api/ha/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity_id: entityId, value }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Sensor update failed.');
  };

  const setEntity = (entityId, value, commit) => {
    setOptimistic((o) => ({ ...o, [entityId]: value }));
    if (!connected) return;

    clearTimeout(timers.current[entityId]);
    timers.current[entityId] = setTimeout(async () => {
      try {
        await commit(value);
      } catch (err) {
        setActionMessage(err.message || 'Update failed.');
      }
      timers.current[entityId] = setTimeout(() => {
        setOptimistic((o) => {
          const { [entityId]: _drop, ...rest } = o;
          return rest;
        });
      }, 6000);
    }, 250);
  };

  const setNumber = (entityId) => (val) =>
    setEntity(entityId, val, (v) => callService('input_number', 'set_value', entityId, { value: v }));

  const setSensor = (entityId) => (val) =>
    setEntity(entityId, val, (v) => sendSensor(entityId, v));

  const setHvacMode = (mode) => {
    setOptimistic((o) => ({ ...o, 'input_select.living_room_hvac_mode': mode }));
    if (!connected) return;
    runAction(`Mode → ${mode}`, () =>
      callService('input_select', 'select_option', 'input_select.living_room_hvac_mode', { option: mode })
    );
  };

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    const generate = async () => {
      setAiLoading(true);
      try {
        const text = await fetchRecommendation(avgStress, avgHr, environment.mode, brightnessPercent);
        if (!cancelled) setRecommendation(text);
      } catch {
        if (!cancelled) setRecommendation('Resident readings are stable. The home is maintaining its current comfort equilibrium.');
      } finally {
        if (!cancelled) setAiLoading(false);
      }
    };
    generate();
    const timer = setInterval(generate, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [connected, avgStress, avgHr, environment.mode, brightnessPercent, fetchRecommendation]);

  return (
    <div className="ark-shell">
      <style>{`
        @keyframes pulseGlow { 0%,100%{opacity:.35;transform:scale(1)} 50%{opacity:.75;transform:scale(1.03)} }
        @keyframes flow { 0%{stroke-dashoffset:100} 100%{stroke-dashoffset:0} }
        @keyframes pulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.1);opacity:.85} }
        .ambient-glow { animation: pulseGlow 8s infinite ease-in-out; }
        .data-line { stroke-dasharray: 10; animation: flow 22s linear infinite; }
        .alert { color: #f87171; animation: pulse 1.4s infinite ease-in-out; }
        .connection-note {
          padding: 12px 16px; margin-top: 16px; border-radius: 12px;
          background: rgba(251,191,36,0.08); border: 1px solid rgba(251,191,36,0.2);
          color: #fbbf24; font-size: 12px;
        }
        .control-row { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
        .control-row button {
          padding: 8px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);
          background: rgba(255,255,255,0.04); color: #e4e4e7; font-size: 12px;
          cursor: pointer; transition: all 0.2s;
        }
        .control-row button:hover:not(:disabled) { background: rgba(255,255,255,0.08); }
        .control-row button:disabled { opacity: 0.4; cursor: not-allowed; }
        .control-row button.active { background: rgba(52,211,153,0.15); border-color: rgba(52,211,153,0.4); color: #6ee7b7; }
        .slider-row { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
        .slider-row label { font-size: 10px; color: #71717a; letter-spacing: 0.1em; text-transform: uppercase; min-width: 60px; }
        .slider-row input[type="range"] {
          flex: 1; height: 4px; appearance: none; background: rgba(255,255,255,0.1);
          border-radius: 2px; outline: none;
        }
        .slider-row input[type="range"]::-webkit-slider-thumb {
          appearance: none; width: 14px; height: 14px; border-radius: 50%;
          background: #a78bfa; cursor: pointer; border: 2px solid #18181b;
        }
        .slider-row .val { font-size: 12px; color: #e4e4e7; min-width: 40px; text-align: right; font-family: monospace; }
        .submetric { margin-top: 8px; display: block; }
      `}</style>

      <div className="ambient-glow" style={{ background: `radial-gradient(circle at center, ${modeColor}55 0%, transparent 65%)` }} />

      <div className="ark-dashboard">
        <header className="topbar">
          <div>
            <div className="eyebrow">ARK HOME SYSTEM</div>
            <h1><Cpu size={18} /> ARK <span>SMART HOME</span></h1>
          </div>
          <div className="header-status">
            <div className={`status-pill ${connected ? 'green' : 'neutral'}`}>
              <ShieldCheck size={14} /> {connected ? 'MAINFRAME LIVE' : 'DEMO MODE'}
            </div>
            <div className="status-pill neutral">
              <Lock size={14} /> TOKEN SERVER-SIDE
            </div>
          </div>
        </header>

        {!connected && (
          <div className="connection-note">{error || 'Home Assistant not reachable. Sliders operate in local demo mode.'}</div>
        )}

        <main className="main-grid">
          <section className="card span-8">
            <div className="card-header">
              <span><Activity size={16} /> Resident wellness</span>
              <span>{connected ? 'Live' : 'Sample'}</span>
            </div>
            <div className="occupant-grid">
              {occupants.map((person) => (
                <div key={person.id} className="occupant-card">
                  <div className="mini-head">
                    <span>{person.name}</span>
                    <span className="device-tag">{person.device}</span>
                  </div>
                  <div className="stat-row">
                    <div className="mini-stat">
                      <Heart size={14} className={person.hr > 85 ? 'alert' : ''} />
                      <strong>{Math.round(person.hr)}</strong>
                      <small>BPM</small>
                    </div>
                    <div className="mini-stat">
                      <Thermometer size={14} />
                      <strong>{person.temp.toFixed(1)}°</strong>
                      <small>TEMP</small>
                    </div>
                    <div className="mini-stat stress">
                      <div className="stress-bar" style={{ height: `${Math.min(100, person.stress)}%` }} />
                      <Activity size={14} />
                      <strong>{Math.round(person.stress)}%</strong>
                      <small>STRESS</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 16, padding: '12px 16px', background: 'rgba(9,9,11,0.5)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' }}>
              <small style={{ color: '#71717a', fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Simulate biometrics (drives automations)</small>
              <Slider label="Stress" min={0} max={100} suffix="%"
                value={occupants[0].stress} onChange={setSensor('sensor.oura_alpha_stress')} />
              <Slider label="Heart" min={40} max={140}
                value={occupants[0].hr} onChange={setSensor('sensor.oura_alpha_heart_rate')} />
            </div>
          </section>

          <section className="card span-4 topology-card">
            <div className="card-header">
              <span><Wifi size={16} className="signal" /> Matter mesh</span>
            </div>
            <svg viewBox="0 0 400 300" className="mesh-diagram">
              <line x1="200" y1="150" x2="80" y2="70" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="320" y2="70" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="80" y2="230" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="320" y2="230" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="80" y1="70" x2="320" y2="70" className="data-line" stroke="rgba(255,255,255,0.08)" strokeWidth="0.5" />
              <circle cx="200" cy="150" r="30" fill="rgba(16,185,129,0.12)" stroke="rgba(52,211,153,0.7)" strokeWidth="1.4" />
              <circle cx="200" cy="150" r="22" fill="rgba(16,185,129,0.22)" stroke="rgba(52,211,153,0.9)" strokeWidth="1.2" />
              <text x="200" y="156" textAnchor="middle" fill="#a7f3d0" fontSize="12" fontWeight="700" fontFamily="monospace">ARK</text>
              <circle cx="80" cy="70" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="80" y="75" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Oura</text>
              <circle cx="320" cy="70" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="320" y="75" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Watch</text>
              <circle cx="80" cy="230" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="80" y="235" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">HVAC</text>
              <circle cx="320" cy="230" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="320" y="235" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Kitchen</text>
            </svg>
            <div className="mesh-summary">
              <span>5 nodes active</span>
              <span className="mesh-health">{connected ? 'MESH HEALTH 100%' : 'STANDBY'}</span>
              <span>latency 2 ms</span>
            </div>
          </section>

          <section className="card span-8">
            <div className="card-header">
              <span><Wind size={16} /> Climate and light</span>
            </div>
            <div className="dual-panel">
              <div className="mini-panel">
                <div style={{ width: '100%' }}>
                  <small>HVAC STATUS</small>
                  <h3>{environment.currentTemp.toFixed(1)}°F</h3>
                  <p>
                    target {environment.targetTemp.toFixed(1)}°F
                    <span className={`mode-badge ${environment.mode === 'cool' ? 'cooling' : environment.mode === 'heat' ? 'heating' : 'balanced'}`}>
                      {modeLabel}
                    </span>
                  </p>
                  <Slider label="Target" min={60} max={85} step={0.5} decimals={1} suffix="°"
                    value={environment.targetTemp} onChange={setNumber('input_number.living_room_hvac_target_temp')} />
                  <div className="control-row">
                    {['off', 'heat', 'cool', 'auto'].map((m) => (
                      <button key={m} disabled={busy} className={environment.mode === m ? 'active' : ''} onClick={() => setHvacMode(m)}>
                        {m.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={`icon-wrap ${environment.mode === 'cool' ? 'cooling' : environment.mode === 'heat' ? 'heating' : 'balanced'}`}>
                  <Wind size={22} />
                </div>
              </div>

              <div className="mini-panel light-panel">
                <div className="light-shell">
                  <small>AMBIENT LIGHT</small>
                  <div className="light-figure">
                    <h3>{brightnessPercent}%</h3>
                    <Lightbulb size={18} style={{ color: modeColor }} />
                  </div>
                  <div className="meter">
                    <span style={{ width: `${brightnessPercent}%`, background: modeColor }} />
                  </div>
                  <Slider label="Bright" min={0} max={255}
                    value={environment.brightness} onChange={setNumber('input_number.living_room_light_brightness')} />
                  <Slider label="Color" min={150} max={500}
                    value={environment.colorTemp} onChange={setNumber('input_number.living_room_light_color_temp')} />
                  <Slider label="Bedroom" min={0} max={255}
                    value={environment.bedroomBrightness} onChange={setNumber('input_number.bedroom_light_brightness')} />
                </div>
              </div>
            </div>
          </section>

          <section className="card span-4">
            <div className="card-header">
              <span><Zap size={16} className="energy" /> Energy link</span>
            </div>
            <div className="energy-box">
              <div className="battery-wrap">
                <svg viewBox="0 0 80 80" className="battery-ring">
                  <circle cx="40" cy="40" r="28" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="6" />
                  <circle cx="40" cy="40" r="28" fill="none" stroke="#34d399" strokeWidth="6" strokeLinecap="round" strokeDasharray={176} strokeDashoffset={176 - (176 * energy.battery) / 100} transform="rotate(-90 40 40)" />
                </svg>
                <span>{Math.round(energy.battery)}%</span>
              </div>
              <div className="energy-metrics">
                <div className="metric-row"><span>grid draw</span><b>{energy.grid.toFixed(1)} kW</b></div>
                <div className="metric-row"><span>solar intake</span><b className="positive">+{energy.solar.toFixed(1)} kW</b></div>
                <div className="metric-row"><span>source</span><b>{connected ? 'HA Live' : 'Demo'}</b></div>
              </div>
            </div>
          </section>

          <section className="card span-12 ai-card">
            <div className="card-header">
              <span><Sparkles size={16} /> ARK recommendation</span>
              <span style={{ fontSize: 10, color: aiLoading ? '#a78bfa' : '#52525b' }}>
                {aiLoading ? 'GENERATING...' : 'LOCAL LLM'}
              </span>
            </div>
            <div className="ai-body">
              <div className={`spark-icon ${aiLoading ? 'pulse' : ''}`}><Sparkles size={22} /></div>
              <p style={{ opacity: aiLoading ? 0.5 : 1, transition: 'opacity 0.3s' }}>{recommendation}</p>
            </div>
          </section>

          <section className="card span-12">
            <div className="card-header">
              <span><BellRing size={16} /> Home harmony</span>
            </div>
            <div className="ecosystem-grid">
              <div className="eco-card">
                <div className="icon-box purple"><Award size={22} /></div>
                <div>
                  <small>AVERAGE STRESS</small>
                  <strong>{avgStress}%</strong>
                  <em>{connected ? 'Live sensor data' : 'Sample values'}</em>
                </div>
              </div>
              <div className="eco-card">
                <div className="icon-box blue"><Clock3 size={22} /></div>
                <div>
                  <small>AVERAGE HEART RATE</small>
                  <strong>{avgHr} bpm</strong>
                  <em>{connected ? 'Live sensor data' : 'Sample values'}</em>
                </div>
              </div>
              <div className="eco-card action-card">
                <div className="icon-box green"><Users size={22} /></div>
                <div>
                  <small>AUTOMATIONS</small>
                  <div className="control-row">
                    <button disabled={busy} onClick={() => pressButton('input_button.simulate_light_sleep', 'Wake sequence')}>Wake</button>
                    <button disabled={busy} onClick={() => pressButton('input_button.simulate_cough', 'Cough response')}>Cough</button>
                  </div>
                  <em>{actionMessage || 'Triggers HA automations'}</em>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}   