import React, { useMemo, useState } from 'react';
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

export default function App() {
  const { states, connected, error, callService } = useHAConnection();
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Show sample data only while HA is unavailable, with the demo status clearly shown.
  const liveStates = connected ? states : {};
  const value = (entity) => liveStates[entity]?.state ?? DEMO[entity];
  const occupants = [
    { id: 'oura', name: 'Alpha', device: 'Oura Ring', hr: numberValue(liveStates, 'sensor.oura_alpha_heart_rate', DEMO['sensor.oura_alpha_heart_rate']), temp: numberValue(liveStates, 'sensor.oura_alpha_temp', DEMO['sensor.oura_alpha_temp']), stress: numberValue(liveStates, 'sensor.oura_alpha_stress', DEMO['sensor.oura_alpha_stress']) },
    { id: 'watch', name: 'Beta', device: 'Watch', hr: numberValue(liveStates, 'sensor.watch_beta_heart_rate', DEMO['sensor.watch_beta_heart_rate']), temp: numberValue(liveStates, 'sensor.watch_beta_temp', DEMO['sensor.watch_beta_temp']), stress: numberValue(liveStates, 'sensor.watch_beta_stress', DEMO['sensor.watch_beta_stress']) },
  ];
  const environment = {
    currentTemp: numberValue(liveStates, 'sensor.living_room_current_temp', DEMO['sensor.living_room_current_temp']),
    targetTemp: numberValue(liveStates, 'input_number.living_room_hvac_target_temp', DEMO['input_number.living_room_hvac_target_temp']),
    mode: textValue(liveStates, 'input_select.living_room_hvac_mode', DEMO['input_select.living_room_hvac_mode']),
    brightness: numberValue(liveStates, 'input_number.living_room_light_brightness', DEMO['input_number.living_room_light_brightness']),
    colorTemp: numberValue(liveStates, 'input_number.living_room_light_color_temp', DEMO['input_number.living_room_light_color_temp']),
  };
  const energy = {
    solar: numberValue(liveStates, 'sensor.solar_array_power', DEMO['sensor.solar_array_power']),
    battery: numberValue(liveStates, 'sensor.home_battery_level', DEMO['sensor.home_battery_level']),
    grid: numberValue(liveStates, 'sensor.grid_draw_power', DEMO['sensor.grid_draw_power']),
  };
  const avgStress = Math.round(occupants.reduce((sum, item) => sum + item.stress, 0) / occupants.length);
  const avgHr = Math.round(occupants.reduce((sum, item) => sum + item.hr, 0) / occupants.length);
  const recommendation = useMemo(() => avgStress > 60
    ? 'Elevated stress readings detected. ARK recommends a quieter lighting scene and a comfortable room temperature.'
    : avgHr < 60
      ? 'Resting heart rate detected. ARK recommends a gentle, warm lighting scene and a comfortable room temperature.'
      : 'Resident readings are within the configured range. The home is following its current comfort settings.', [avgStress, avgHr]);

  const runAction = async (label, action) => {
    setBusy(true);
    setActionMessage('');
    try {
      await action();
      setActionMessage(`${label} sent to Home Assistant.`);
    } catch (err) {
      setActionMessage(err.message || 'The Home Assistant action failed.');
    } finally {
      setBusy(false);
    }
  };

  const updateTargetTemp = (delta) => runAction('Temperature update', () => callService(
    'input_number', 'set_value', 'input_number.living_room_hvac_target_temp',
    { value: Math.max(60, Math.min(85, environment.targetTemp + delta)) }
  ));
  const pressButton = (entityId, label) => runAction(label, () => callService('input_button', 'press', entityId));
  const modeLabel = environment.mode === 'cool' ? 'Cooling' : environment.mode === 'heat' ? 'Heating' : environment.mode === 'off' ? 'Off' : 'Auto';
  const brightnessPercent = Math.round((environment.brightness / 255) * 100);

  return (
    <div className="ark-shell">
      <style>{`@keyframes pulseGlow{0%,100%{opacity:.4;transform:scale(1)}50%{opacity:.8;transform:scale(1.02)}}@keyframes flow{0%{stroke-dashoffset:100}100%{stroke-dashoffset:0}}.ambient-glow{animation:pulseGlow 8s infinite ease-in-out}.data-line{stroke-dasharray:10;animation:flow 22s linear infinite}`}</style>
      <div className="ambient-glow" style={{ background: 'radial-gradient(circle at center, #fef08a55 0%, transparent 65%)' }} />
      <div className="ark-dashboard">
        <header className="topbar">
          <div><div className="eyebrow">ARK HOME SYSTEM</div><h1><Cpu size={18} /> ARK <span>SMART HOME</span></h1></div>
          <div className="header-status">
            <div className={`status-pill ${connected ? 'green' : 'neutral'}`}><ShieldCheck size={14} /> {connected ? 'HOME ASSISTANT LIVE' : 'DEMO DATA • OFFLINE'}</div>
            <div className="status-pill neutral"><Lock size={14} /> TOKEN SERVER-SIDE</div>
          </div>
        </header>
        {!connected && <div className="connection-note" role="status">{error || 'Connect Home Assistant to replace sample readings with live entity states.'} Sample readings are shown; controls are disabled while offline.</div>}
        <main className="main-grid">
          <section className="card span-8">
            <div className="card-header"><span><Activity size={16} /> Resident wellness</span><span>{connected ? 'Live entities' : 'Sample values'}</span></div>
            <div className="occupant-grid">
              {occupants.map((person) => <div key={person.id} className="occupant-card">
                <div className="mini-head"><span>{person.name}</span><span className="device-tag">{person.device}</span></div>
                <div className="stat-row">
                  <div className="mini-stat"><Heart size={14} className={person.hr > 85 ? 'alert' : ''} /><strong>{Math.round(person.hr)}</strong><small>BPM</small></div>
                  <div className="mini-stat"><Thermometer size={14} /><strong>{person.temp.toFixed(1)}°</strong><small>TEMP</small></div>
                  <div className="mini-stat stress"><div className="stress-bar" style={{ height: `${Math.min(100, person.stress)}%` }} /><Activity size={14} /><strong>{Math.round(person.stress)}%</strong><small>STRESS</small></div>
                </div>
              </div>)}
            </div>
          </section>
          <section className="card span-4 topology-card">
            <div className="card-header"><span><Wifi size={16} className="signal" /> Home Assistant link</span></div>
            <div className="link-status"><span className={`link-dot ${connected ? 'online' : ''}`} />{connected ? 'Connected and polling every 5 seconds' : 'Waiting for configured Home Assistant URL and token'}</div>
            <div className="mesh-summary"><span>Read-only state sync</span><span className="mesh-health">{connected ? 'CONNECTED' : 'OFFLINE'}</span></div>
          </section>
          <section className="card span-8">
            <div className="card-header"><span><Wind size={16} /> Climate and light</span></div>
            <div className="dual-panel">
              <div className="mini-panel"><div><small>HVAC STATUS</small><h3>{environment.currentTemp.toFixed(1)}°F</h3><p>target {environment.targetTemp.toFixed(1)}°F <span className={`mode-badge ${environment.mode}`}>{modeLabel}</span></p>
                <div className="control-row"><button disabled={!connected || busy} onClick={() => updateTargetTemp(-1)}>− 1°</button><button disabled={!connected || busy} onClick={() => updateTargetTemp(1)}>+ 1°</button></div>
              </div><div className={`icon-wrap ${environment.mode}`}><Wind size={22} /></div></div>
              <div className="mini-panel light-panel"><div className="light-shell"><small>AMBIENT LIGHT</small><div className="light-figure"><h3>{brightnessPercent}%</h3><Lightbulb size={18} /></div><div className="meter"><span style={{ width: `${brightnessPercent}%`, background: '#fef08a' }} /></div><small className="submetric">Color temperature: {environment.colorTemp} mired</small></div></div>
            </div>
          </section>
          <section className="card span-4"><div className="card-header"><span><Zap size={16} className="energy" /> Energy link</span></div>
            <div className="energy-box"><div className="battery-wrap"><svg viewBox="0 0 80 80" className="battery-ring"><circle cx="40" cy="40" r="28" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="6" /><circle cx="40" cy="40" r="28" fill="none" stroke="#34d399" strokeWidth="6" strokeLinecap="round" strokeDasharray={176} strokeDashoffset={176 - (176 * energy.battery) / 100} transform="rotate(-90 40 40)" /></svg><span>{Math.round(energy.battery)}%</span></div>
              <div className="energy-metrics"><div className="metric-row"><span>grid draw</span><b>{energy.grid.toFixed(1)} kW</b></div><div className="metric-row"><span>solar intake</span><b className="positive">+{energy.solar.toFixed(1)} kW</b></div><div className="metric-row"><span>data source</span><b>{connected ? 'Home Assistant' : 'Demo'}</b></div></div>
            </div>
          </section>
          <section className="card span-12 ai-card"><div className="card-header"><span><Sparkles size={16} /> ARK recommendation</span></div><div className="ai-body"><div className="spark-icon"><Sparkles size={22} /></div><p>{recommendation}</p></div></section>
          <section className="card span-12"><div className="card-header"><span><BellRing size={16} /> Home controls</span></div>
            <div className="ecosystem-grid">
              <div className="eco-card"><div className="icon-box blue"><Clock3 size={22} /></div><div><small>AVERAGE HEART RATE</small><strong>{avgHr} bpm</strong><em>{connected ? 'From configured HA sensors' : 'Example reading only'}</em></div></div>
              <div className="eco-card"><div className="icon-box purple"><Award size={22} /></div><div><small>AVERAGE STRESS</small><strong>{avgStress}%</strong><em>{connected ? 'From configured HA sensors' : 'Example reading only'}</em></div></div>
              <div className="eco-card action-card"><div className="icon-box green"><Users size={22} /></div><div><small>SIMULATION BUTTONS</small><div className="control-row"><button disabled={!connected || busy} onClick={() => pressButton('input_button.simulate_light_sleep', 'Wake sequence')}>Simulate wake</button><button disabled={!connected || busy} onClick={() => pressButton('input_button.simulate_cough', 'Cough response')}>Simulate cough</button></div><em>{actionMessage || 'Runs the Home Assistant prototype automations.'}</em></div></div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
