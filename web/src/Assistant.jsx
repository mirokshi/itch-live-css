// The editor's AI assistant panel (logic in assistant.js): the user's provider, model and key, what they
// want, then the answer to apply to the editor (and undo). The key stays in this browser: in memory, or
// in localStorage only if the user ticks "remember".

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PROVIDERS, ROUNDS, runAssistant } from './assistant.js';

const stored = (provider) => {
  try {
    return localStorage.getItem(`assistantKey:${provider}`) ?? '';
  } catch {
    return '';
  }
};

// apply(config) puts the answer in the editor and returns the undo function
export function Assistant({ page, css, html, accent, effects, apply }) {
  const { t, i18n } = useTranslation();
  const [provider, setProvider] = useState('anthropic');
  const [model, setModel] = useState(PROVIDERS.anthropic.model);
  const [key, setKey] = useState(() => stored('anthropic'));
  const [remember, setRemember] = useState(() => stored('anthropic') !== '');
  const [request, setRequest] = useState('');
  const [state, setState] = useState(null); // { step } | { error } | { result } | { applied, undo }

  const choose = (p) => {
    if (!p) return;
    setProvider(p);
    setModel(PROVIDERS[p].model);
    setKey(stored(p));
    setRemember(stored(p) !== '');
  };
  const keep = (value, on = remember) => {
    try {
      if (on && value) localStorage.setItem(`assistantKey:${provider}`, value);
      else localStorage.removeItem(`assistantKey:${provider}`);
    } catch {}
  };

  const run = async () => {
    keep(key);
    setState({ step: 1 });
    try {
      const result = await runAssistant({
        provider, key: key.trim(), model: model.trim(), request, page, css, html, accent, effects,
        lang: i18n.language, onStep: (step) => setState({ step }),
      });
      setState({ result });
    } catch (err) {
      setState({ error: err.message });
    }
  };

  const busy = !!state?.step;
  const result = state?.result;
  const errors = result?.problems.filter((p) => p.level === 'error').length ?? 0;
  return (
    // a group, not a form: the editor around it is already one
    <div className="space-y-3" role="group" aria-label={t('assistant.title')}>
      <p className="text-sm text-muted-foreground">{t('assistant.hint')}</p>
      <ToggleGroup type="single" variant="outline" value={provider} onValueChange={choose} aria-label={t('assistant.provider')}>
        {Object.entries(PROVIDERS).map(([k, p]) => <ToggleGroupItem key={k} value={k}>{p.name}</ToggleGroupItem>)}
      </ToggleGroup>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="assistant-key">{t('assistant.key')}</Label>
          <Input id="assistant-key" type="password" autoComplete="off" placeholder={PROVIDERS[provider].keyHint} value={key}
            onChange={(e) => { setKey(e.target.value); if (remember) keep(e.target.value); }} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="assistant-model">{t('assistant.model')}</Label>
          <Input id="assistant-model" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="assistant-remember" checked={remember} onCheckedChange={(v) => { setRemember(v === true); keep(key, v === true); }} />
        <Label htmlFor="assistant-remember">{t('assistant.remember')}</Label>
      </div>
      <div className="space-y-1">
        <Label htmlFor="assistant-request">{t('assistant.request')}</Label>
        <Textarea id="assistant-request" rows={3} placeholder={t('assistant.placeholder')} value={request} onChange={(e) => setRequest(e.target.value)} />
      </div>
      <Button type="button" disabled={busy || !key.trim() || !request.trim()} onClick={run}>{busy ? t('assistant.working', { step: state.step, max: ROUNDS }) : t('assistant.go')}</Button>
      <div aria-live="polite" className="space-y-2 text-sm">
        {state?.error && <p className="text-destructive">{t('assistant.failed', { error: state.error })}</p>}
        {result && (
          <>
            <p>{result.config.summary}</p>
            <p className="text-muted-foreground">
              {t('assistant.outcome', {
                effects: result.config.effects.map((k) => t(`ideas.${k}_name`)).join(', ') || t('assistant.noEffects'),
                chars: result.config.css.length.toLocaleString(i18n.language),
                rounds: result.rounds,
              })}
              {' '}{errors ? t('assistant.stillErrors', { count: errors }) : t('assistant.clean')}
            </p>
            <div className="flex gap-2">
              <Button type="button" onClick={() => setState({ applied: true, undo: apply(result.config) })}>{t('assistant.apply')}</Button>
              <Button type="button" variant="outline" onClick={() => setState(null)}>{t('assistant.discard')}</Button>
            </div>
          </>
        )}
        {state?.applied && (
          <div className="flex items-center gap-2">
            <p>{t('assistant.applied')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => { state.undo(); setState(null); }}>{t('assistant.undo')}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
