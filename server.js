import express from 'express';
import 'dotenv/config';

const app = express();
const port = Number(process.env.PORT || 3001);
const haBaseUrl = (process.env.HA_URL || '').replace(/\/+$/, '');
const haToken = process.env.HA_TOKEN || '';

app.use(express.json({ limit: '16kb' }));

const allowedEntities = new Set([
  'sensor.oura_alpha_heart_rate', 'sensor.oura_alpha_temp', 'sensor.oura_alpha_stress',
  'sensor.watch_beta_heart_rate', 'sensor.watch_beta_temp', 'sensor.watch_beta_stress',
  'sensor.living_room_current_temp', 'input_number.living_room_hvac_target_temp',
  'input_number.living_room_light_brightness', 'input_number.living_room_light_color_temp',
  'input_number.bedroom_light_brightness', 'input_number.bedroom_light_color_temp',
  'input_select.living_room_hvac_mode', 'sensor.solar_array_power',
  'sensor.home_battery_level', 'sensor.grid_draw_power',
  'input_button.simulate_cough', 'input_button.simulate_light_sleep',
]);

const allowedServices = new Set([
  'input_number.set_value', 'input_select.select_option', 'input_button.press',
]);

const simulatedSensors = new Set([
  'sensor.oura_alpha_heart_rate',
  'sensor.oura_alpha_stress',
  'sensor.watch_beta_heart_rate',
  'sensor.watch_beta_stress',
]);

function configurationError() {
  if (!haBaseUrl || !haToken) return 'Set HA_URL and HA_TOKEN in the local .env file.';
  return null;
}

async function callHomeAssistant(path, options = {}) {
  const configError = configurationError();
  if (configError) {
    const error = new Error(configError);
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${haBaseUrl}/api${path}`, {
    ...options,
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${haToken}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = new Error(`Home Assistant returned HTTP ${response.status}. Check the URL, token, and entity configuration.`);
    error.status = 502;
    throw error;
  }

  return response.status === 204 ? null : response.json();
}

app.get('/api/ha/states', async (_req, res) => {
  try {
    const allStates = await callHomeAssistant('/states');
    const states = Object.fromEntries(
      allStates
        .filter((entity) => allowedEntities.has(entity.entity_id))
        .map((entity) => [entity.entity_id, { state: entity.state, attributes: entity.attributes || {} }])
    );
    res.set('Cache-Control', 'no-store').json({ states });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Home Assistant request failed.' });
  }
});

app.post('/api/ha/service', async (req, res) => {
  const { domain, service, entity_id: entityId, data = {} } = req.body || {};
  const serviceName = `${domain}.${service}`;

  if (!allowedServices.has(serviceName) || !allowedEntities.has(entityId)) {
    return res.status(400).json({ error: `Not allowed: ${serviceName} on ${entityId}` });
  }

  try {
    const serviceData =
      serviceName === 'input_number.set_value'
        ? { value: Number(data.value) }
        : serviceName === 'input_select.select_option'
          ? { option: data.option }
          : {};

    await callHomeAssistant(`/services/${domain}/${service}`, {
      method: 'POST',
      body: JSON.stringify({ ...serviceData, entity_id: entityId }),
    });

    res.json({ ok: true });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Home Assistant service call failed.' });
  }
});

app.post('/api/ha/state', async (req, res) => {
  const { entity_id: entityId, value } = req.body || {};
  const n = Number(value);

  if (!simulatedSensors.has(entityId) || !Number.isFinite(n)) {
    return res.status(400).json({ error: `Not allowed: ${entityId}` });
  }

  try {
    let attributes = {};
    try {
      const current = await callHomeAssistant(`/states/${entityId}`);
      attributes = current?.attributes || {};
    } catch { /* entity may not exist yet */ }

    await callHomeAssistant(`/states/${entityId}`, {
      method: 'POST',
      body: JSON.stringify({ state: String(n), attributes }),
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'State update failed.' });
  }
});

app.post('/api/ai/recommend', async (req, res) => {
  const { avgStress, avgHr, mode, brightness } = req.body || {};

  const prompt = `You are ARK, a calm domestic intelligence system embedded in a smart home. Based on this state, give ONE short recommendation (max 2 sentences) about comfort, health, or social well-being. Be poetic but brief. No preamble.

State: average stress ${avgStress}%, average heart rate ${avgHr} bpm, HVAC mode ${mode}, lighting ${brightness}%.`;

  try {
    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gemma4:26b',
        prompt,
        stream: false,
        options: { temperature: 0.7, num_predict: 80 },
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) throw new Error(`Ollama returned ${response.status}`);

    const result = await response.json();
    res.json({ recommendation: result.response?.trim() || 'Home is in balance.' });
  } catch (error) {
    res.status(502).json({ error: error.message || 'Ollama unavailable' });
  }
});

app.use(express.static('dist'));

app.get('*', (_req, res) => {
  res.sendFile('index.html', { root: 'dist' });
});

app.listen(port, '0.0.0.0', () => console.log(`ARK server listening on port ${port}`));   