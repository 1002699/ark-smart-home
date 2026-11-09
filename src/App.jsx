import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Award,
  BatteryCharging,
  BellRing,
  Clock3,
  Cpu,
  Droplet,
  Heart,
  Lightbulb,
  Lock,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Users,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react';
const HA_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiI0OWI0ZDY3OTc2ZTM0YjE3ODg2NTdhMDQ5MzcxMDk2ZiIsImlhdCI6MTc5NDE4OTQ3MywiZXhwIjoyMTA5NTQ5NDczfQ.xf5MPcj86VZPqibr-8jyAjmiivQNBrMV9ANhjQrbzPY';   
const generateDrift = (current, min, max, maxDelta) => {
  const delta = (Math.random() * maxDelta * 2) - maxDelta;
  return Math.max(min, Math.min(max, current + delta));
};

const initialOccupants = [
  { id: '1', name: 'Ava', device: 'Oura Ring', hr: 72, temp: 98.4, stress: 35 },
  { id: '2', name: 'Noah', device: 'Wear OS', hr: 68, temp: 98.2, stress: 28 },
  { id: '3', name: 'Lena', device: 'Bio Patch', hr: 79, temp: 98.7, stress: 42 },
];

const climatePreset = (stress, hr) => {
  if (hr > 82 || stress > 62) {
    return { targetTemp: 68, hvacMode: 'Cooling', lighting: 38, color: '#7dd3fc' };
  }
  if (hr < 60) {
    return { targetTemp: 73, hvacMode: 'Heating', lighting: 62, color: '#fdba74' };
  }
  return { targetTemp: 70, hvacMode: 'Balanced', lighting: 80, color: '#fef08a' };
};

export default function App() {
  const [occupants, setOccupants] = useState(initialOccupants);
  const [environment, setEnvironment] = useState({
    targetTemp: 70,
    currentTemp: 71.2,
    hvacMode: 'Balanced',
    lightingIntensity: 80,
    lightingColor: '#fef08a',
    humidity: 46,
  });
  const [energy, setEnergy] = useState({
    batteryLevel: 84,
    gridDraw: 1.4,
    solarInput: 2.3,
    mode: 'Off-Peak Reserve',
    tariff: 'Off-Peak $0.08/kWh',
  });
  const [aiSuggestion, setAiSuggestion] = useState('ARK is harmonizing the home environment for calm, comfort, and flow.');
  const [suggestedAction, setSuggestedAction] = useState({
    title: 'Host Patio Dinner',
    detail: 'Conditions are ideal for a restorative social hour this evening.',
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');

  useEffect(() => {
    const interval = setInterval(() => {
      setOccupants((prev) =>
        prev.map((occ) => ({
          ...occ,
          hr: generateDrift(occ.hr, 52, 118, 2.2),
          temp: generateDrift(occ.temp, 97.2, 99.5, 0.12),
          stress: generateDrift(occ.stress, 10, 88, 4.5),
        }))
      );

      setEnergy((prev) => ({
        ...prev,
        solarInput: generateDrift(prev.solarInput, 1.2, 3.7, 0.25),
        batteryLevel:
          prev.batteryLevel < 99 && prev.solarInput > 1.5
            ? Math.min(99, prev.batteryLevel + 0.12)
            : prev.batteryLevel,
        gridDraw: generateDrift(prev.gridDraw, 0.1, 2.8, 0.3),
      }));
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const avgStress = occupants.reduce((sum, curr) => sum + curr.stress, 0) / occupants.length;
    const avgHr = occupants.reduce((sum, curr) => sum + curr.hr, 0) / occupants.length;
    const nextState = climatePreset(avgStress, avgHr);

    setEnvironment((prev) => ({
      ...prev,
      targetTemp: nextState.targetTemp,
      hvacMode: nextState.hvacMode,
      lightingIntensity: nextState.lighting,
      lightingColor: nextState.color,
      currentTemp:
        prev.currentTemp > nextState.targetTemp ? prev.currentTemp - 0.08 : prev.currentTemp + 0.08,
      humidity: 44 + Math.max(0, 18 - avgStress),
    }));
  }, [occupants]);

  const fetchKarmicSuggestion = useCallback(async () => {
    setIsGenerating(true);

    try {
      const avgStress = Math.round(
        occupants.reduce((sum, curr) => sum + curr.stress, 0) / occupants.length
      );
      const avgHr = Math.round(
        occupants.reduce((sum, curr) => sum + curr.hr, 0) / occupants.length
      );

      const apiKey = customApiKey.trim();

      if (!apiKey) {
        setTimeout(() => {
          setAiSuggestion(
            `Ambient state optimized. Average heart rate is ${avgHr} bpm with ${avgStress}% resident stress. ${environment.hvacMode} airflow and ${environment.lightingIntensity}% lighting are preserving household calm.`
          );
          setSuggestedAction({
            title: 'Evening Reset',
            detail: `A short restorative routine will offset the current ${avgStress}% stress load.`,
          });
          setIsGenerating(false);
        }, 1000);
        return;
      }

      const systemPrompt = `You are ARK, a domestic intelligence system that optimizes household comfort, health, and social harmony. Respond as JSON: {
        "aiMessage": "short calm guidance",
        "actionTitle": "one brief title",
        "actionDetail": "one sentence reason"
      }`;

      const userQuery = `Current home state: average heart rate ${avgHr} bpm, average stress ${avgStress}%, HVAC mode ${environment.hvacMode}, lighting ${environment.lightingIntensity}%, humidity ${environment.humidity}%. Social energy is moderate.`;

      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
      const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { responseMimeType: 'application/json' },
      };

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const result = await response.json();
      const text = result.candidates?.[0]?.content?.parts?.[0]?.text;

      if (text) {
        const parsed = JSON.parse(text);
        setAiSuggestion(parsed.aiMessage || 'Home harmony is steady and in balance.');
        setSuggestedAction({
          title: parsed.actionTitle || 'Evening Reset',
          detail: parsed.actionDetail || 'Maintaining calm through predictable, low-stress routines.',
        });
      }
    } catch (error) {
      console.error('AI fetch error:', error);
      setAiSuggestion('Biosignals are stable. ARK is protecting the home with a low-stimulation schedule.');
      setSuggestedAction({
        title: 'Quiet Recovery',
        detail: 'The system is reducing sensory load to preserve comfort and focus.',
      });
    } finally {
      setIsGenerating(false);
    }
  }, [customApiKey, occupants, environment, environment.humidity, environment.hvacMode, environment.lightingIntensity]);

  useEffect(() => {
    fetchKarmicSuggestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const avgStress = Math.round(
    occupants.reduce((sum, curr) => sum + curr.stress, 0) / occupants.length
  );
  const avgHr = Math.round(occupants.reduce((sum, curr) => sum + curr.hr, 0) / occupants.length);

  return (
    <div className="ark-shell">
      <style>{`
        @keyframes pulseGlow {
          0%, 100% { opacity: 0.4; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(1.02); }
        }
        @keyframes flow {
          0% { stroke-dashoffset: 100; }
          100% { stroke-dashoffset: 0; }
        }
        .ambient-glow {
          animation: pulseGlow 8s infinite ease-in-out;
        }
        .data-line {
          stroke-dasharray: 10;
          animation: flow 22s linear infinite;
        }
      `}</style>

      <div
        className="ambient-glow"
        style={{
          background: `radial-gradient(circle at center, ${environment.lightingColor}90 0%, rgba(8, 10, 18, 0) 65%)`,
        }}
      />

      <div className="ark-dashboard">
        <header className="topbar">
          <div>
            <div className="eyebrow">ARK HOME SYSTEM</div>
            <h1>
              <Cpu size={18} /> ARK <span>SMART HOME</span>
            </h1>
          </div>

          <div className="header-status">
            <div className="status-pill green">
              <ShieldCheck size={14} /> SECURE MESH
            </div>
            <div className="status-pill neutral">
              <Lock size={14} /> ENCRYPTED LOCAL
            </div>
          </div>
        </header>

        <main className="main-grid">
          <section className="card span-8">
            <div className="card-header">
              <span><Activity size={16} /> Resident wellness</span>
            </div>

            <div className="occupant-grid">
              {occupants.map((occ) => (
                <div key={occ.id} className="occupant-card">
                  <div className="mini-head">
                    <span>{occ.name}</span>
                    <span className="device-tag">{occ.device}</span>
                  </div>

                  <div className="stat-row">
                    <div className="mini-stat">
                      <Heart size={14} className={occ.hr > 85 ? 'alert' : ''} />
                      <strong>{Math.round(occ.hr)}</strong>
                      <small>BPM</small>
                    </div>
                    <div className="mini-stat">
                      <Thermometer size={14} />
                      <strong>{occ.temp.toFixed(1)}°</strong>
                      <small>TEMP</small>
                    </div>
                    <div className="mini-stat stress">
                      <div className="stress-bar" style={{ height: `${occ.stress}%` }} />
                      <Activity size={14} />
                      <strong>{Math.round(occ.stress)}%</strong>
                      <small>STRESS</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card span-4 topology-card">
            <div className="card-header">
              <span><Wifi size={16} className="signal" /> Matter mesh</span>
            </div>

            <svg viewBox="0 0 400 300" className="mesh-diagram" aria-label="Network topology">
              <line x1="200" y1="150" x2="80" y2="70" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="320" y2="70" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="80" y2="230" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />
              <line x1="200" y1="150" x2="320" y2="230" className="data-line" stroke="rgba(255,255,255,0.17)" strokeWidth="1.2" />

              <circle cx="200" cy="150" r="30" fill="rgba(16,185,129,0.12)" stroke="rgba(52,211,153,0.7)" strokeWidth="1.4" />
              <circle cx="200" cy="150" r="22" fill="rgba(16,185,129,0.22)" stroke="rgba(52,211,153,0.9)" strokeWidth="1.2" />
              <text x="200" y="156" textAnchor="middle" fill="#a7f3d0" fontSize="12" fontWeight="700" fontFamily="monospace">ARK</text>

              <circle cx="80" cy="70" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="80" y="75" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Oura</text>
              <circle cx="320" cy="70" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="320" y="75" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Wear</text>
              <circle cx="80" cy="230" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="80" y="235" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">HVAC</text>
              <circle cx="320" cy="230" r="16" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.2)" />
              <text x="320" y="235" textAnchor="middle" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Kitchen</text>
            </svg>

            <div className="mesh-summary">
              <span>5 nodes active</span>
              <span className="mesh-health">mesh health 100%</span>
              <span>latency 2 ms</span>
            </div>
          </section>

          <section className="card span-8">
            <div className="card-header">
              <span><Wind size={16} /> Climate and light</span>
            </div>

            <div className="dual-panel">
              <div className="mini-panel">
                <div>
                  <small>HVAC STATUS</small>
                  <h3>{environment.currentTemp.toFixed(1)}°F</h3>
                  <p>
                    target {environment.targetTemp}°F
                    <span className={`mode-badge ${environment.hvacMode.toLowerCase()}`}>
                      {environment.hvacMode}
                    </span>
                  </p>
                </div>
                <div className={`icon-wrap ${environment.hvacMode.toLowerCase()}`}>
                  <Wind size={22} />
                </div>
              </div>

              <div className="mini-panel light-panel">
                <div className="light-shell">
                  <small>AMBIENT LIGHT</small>
                  <div className="light-figure">
                    <h3>{environment.lightingIntensity}%</h3>
                    <Lightbulb size={18} style={{ color: environment.lightingColor }} />
                  </div>
                  <div className="meter">
                    <span style={{ width: `${environment.lightingIntensity}%`, background: environment.lightingColor }} />
                  </div>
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
                  <circle
                    cx="40"
                    cy="40"
                    r="28"
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={176}
                    strokeDashoffset={176 - (176 * energy.batteryLevel) / 100}
                    transform="rotate(-90 40 40)"
                  />
                </svg>
                <span>{Math.round(energy.batteryLevel)}%</span>
              </div>

              <div className="energy-metrics">
                <div className="metric-row"><span>grid draw</span><b>{energy.gridDraw.toFixed(1)} kW</b></div>
                <div className="metric-row"><span>solar intake</span><b className="positive">+{energy.solarInput.toFixed(1)} kW</b></div>
                <div className="metric-row"><span>tariff</span><b>{energy.tariff}</b></div>
                <div className="metric-row mode-row"><span>mode</span><em>{energy.mode}</em></div>
              </div>
            </div>
          </section>

          <section className="card span-12 ai-card">
            <div className="card-header ai-header">
              <span><Sparkles size={16} /> AI recommendation</span>
              <input
                type="password"
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                placeholder="Gemini API key"
                aria-label="Google Gemini API key"
              />
            </div>

            <div className="ai-body">
              <div className={`spark-icon ${isGenerating ? 'pulse' : ''}`}>
                <Sparkles size={22} />
              </div>
              <p>{aiSuggestion}</p>
              <button onClick={fetchKarmicSuggestion} disabled={isGenerating}>
                {isGenerating ? 'Processing...' : 'Recalculate'}
              </button>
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
                  <small>VIRTUE SCORE</small>
                  <strong>8,420</strong>
                  <em>+120 from energy sharing</em>
                </div>
              </div>

              <div className="eco-card">
                <div className="icon-box blue"><Clock3 size={22} /></div>
                <div>
                  <small>SOCIAL INDEX</small>
                  <strong>{avgStress < 50 ? 'Optimal' : 'Moderate'}</strong>
                  <em>Average heart rate {avgHr} bpm</em>
                </div>
              </div>

              <div className="eco-card action-card">
                <div className="icon-box green"><Users size={22} /></div>
                <div>
                  <small>SUGGESTED ACTION</small>
                  <strong>{suggestedAction.title}</strong>
                  <em>{suggestedAction.detail}</em>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
