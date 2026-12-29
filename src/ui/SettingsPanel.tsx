import { SENSITIVITY_RANGE, type Settings } from '../core/settings.ts';
import { strings } from './strings.ts';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

export function SettingsPanel({ settings, onChange }: Props) {
  const set = (part: Partial<Settings>) => {
    onChange({ ...settings, ...part });
  };
  const { tips } = settings;
  return (
    <fieldset className="settings">
      <legend>{strings.settings}</legend>
      <Slider
        label={strings.volume}
        value={settings.volume}
        range={{ min: 0, max: 1 }}
        onChange={(volume) => {
          set({ volume });
        }}
      />
      <Slider
        label={strings.sensitivity}
        value={settings.sensitivity}
        range={SENSITIVITY_RANGE}
        onChange={(sensitivity) => {
          set({ sensitivity });
        }}
      />
      <Check
        label={strings.lowQuality}
        checked={settings.quality === 'low'}
        onChange={(low) => {
          set({ quality: low ? 'low' : 'high' });
        }}
      />
      <Check
        label={strings.captions}
        checked={settings.captions}
        onChange={(captions) => {
          set({ captions });
        }}
      />
      <Check
        label={strings.tips}
        checked={tips.prankster || tips.teacher}
        onChange={(on) => {
          set({ tips: { prankster: on, teacher: on } });
        }}
      />
    </fieldset>
  );
}

interface SliderProps {
  label: string;
  value: number;
  range: { min: number; max: number };
  onChange: (value: number) => void;
}

function Slider({ label, value, range, onChange }: SliderProps) {
  return (
    <label>
      {label}
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={0.05}
        value={value}
        onChange={(e) => {
          onChange(e.target.valueAsNumber);
        }}
      />
      <output>{Math.round(value * 100)}%</output>
    </label>
  );
}

interface CheckProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Check({ label, checked, onChange }: CheckProps) {
  return (
    <label>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      {label}
    </label>
  );
}
