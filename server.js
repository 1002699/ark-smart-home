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
    error.status = response.status === 401 ? 502 : 502;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

app.get('/api/ha/states', async (_req, res) => {
  try {
    const allStates = await callHomeAssistant('/states');
    const states = Object.fromEntries(allStates
      .filter((entity) => allowedEntities.has(entity.entity_id))
      .map((entity) => [entity.entity_id, { state: entity.state, attributes: entity.attributes || {} }]));
    res.set('Cache-Control', 'no-store').json({ states });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Home Assistant request failed.' });
  }
});

app.post('/api/ha/service', async (req, res) => {
  const { domain, service, entity_id: entityId, data = {} } = req.body || {};
  const serviceName = `${domain}.${service}`;
  if (!allowedServices.has(serviceName) || !allowedEntities.has(entityId)) {
    return res.status(400).json({ error: 'That Home Assistant service or entity is not allowed.' });
  }
  if (serviceName === 'input_number.set_value' && (!Number.isFinite(Number(data.value)) || entityId !== 'input_number.living_room_hvac_target_temp')) {
    return res.status(400).json({ error: 'Only a numeric living-room temperature target is writable.' });
  }
  if (serviceName === 'input_select.select_option' && (entityId !== 'input_select.living_room_hvac_mode' || !['off', 'heat', 'cool', 'auto'].includes(data.option))) {
    return res.status(400).json({ error: 'Invalid HVAC mode.' });
  }
  if (serviceName === 'input_button.press' && !['input_button.simulate_cough', 'input_button.simulate_light_sleep'].includes(entityId)) {
    return res.status(400).json({ error: 'Only the configured simulation buttons can be pressed.' });
  }
  try {
    const serviceData = serviceName === 'input_number.set_value' ? { value: Number(data.value) } : serviceName === 'input_select.select_option' ? { option: data.option } : {};
    await callHomeAssistant(`/services/${domain}/${service}`, {
      method: 'POST',
      body: JSON.stringify({ ...serviceData, entity_id: entityId }),
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Home Assistant service call failed.' });
  }
});

app.use(express.static('dist'));
app.get('*', (_req, res) => res.sendFile('index.html', { root: 'dist' }));
app.listen(port, '0.0.0.0', () => console.log(`ARK server listening on port ${port}`));
