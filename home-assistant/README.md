# Home Assistant prototype configuration

This folder adds a Home Assistant **mock-device package** and automations based on the configuration shared for ARK. The helpers let you exercise the scenarios without physical HVAC or lights. The React app currently remains a visual simulator; these YAML files do not connect the browser dashboard to Home Assistant yet.

## Install the mock package

Copy `packages/ark_mock_devices.yaml` into your Home Assistant `config/packages/` directory. Enable packages in `configuration.yaml` if they are not already enabled:

```yaml
homeassistant:
  packages: !include_dir_named packages
```

If `homeassistant:` already exists, add `packages:` under that existing key rather than creating a duplicate. Then copy `automations.yaml` into the HA configuration directory (or merge its list entries into the existing automation file), validate the configuration, and restart/reload Home Assistant.

The package creates helper entities for climate targets, lighting values, biometrics, energy values, and the two simulation buttons. The automation actions update helper values, not physical devices. Use the `input_number` values to simulate sensor readings in Developer Tools or the Helpers UI. Press `input_button.simulate_cough` and `input_button.simulate_light_sleep` to exercise the button-driven sequences.

## Connect real devices

For real hardware, replace helper-writing actions with the corresponding integration entities and services—for example, `climate.set_temperature` for a climate entity and `light.turn_on` for real lights. Verify entity IDs in **Settings → Devices & services → Entities** before enabling automations. The dashboard's browser data remains simulated until a Home Assistant API integration is implemented.

## Important behavior note

The numeric-state rules fire when a value crosses its threshold; they do not repeatedly fire while a value remains above/below it. The stress automation runs if either stress sensor crosses above 60. Consider adding a time condition or a manual override before using biometric values to control real HVAC or lighting.
