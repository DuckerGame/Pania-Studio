import { locale, plural } from './index';

/** The usage panel of the HUD (src/usagepanel.ts); the words are those of T3's mobile app. */
export const S = locale({
  en: {
    title: 'AI usage',
    demo: 'demo',
    leftTab: 'Left',
    usedTab: 'Used',
    left: (percent: number) => `${percent}% left`,
    used: (percent: number) => `${percent}% used`,
    refill: (percent: number, time: string) => `↻ +${percent}% in ${time}`,
    resets: (time: string) => `resets in ${time}`,
    resetsNow: 'resets momentarily',
    pace: { ahead: 'ahead of pace', on: 'on pace', under: 'under pace' },
    credits: (n: number) => `${n} ${plural(n, 'reset credit', 'reset credits')} banked`,
    account: (n: number) => `Account ${n}`,
    none: 'No provider reports subscription limits.',
    // why a provider has none
    needsAccess: 'Allow usage access in T3 to show its limits.',
    unreadable: 'Could not read limits.',
    empty: 'No limits reported.',
    stale: 'Could not refresh limits. Showing the last known values.',
  },
  de: {
    title: 'KI-Nutzung',
    demo: 'Demo',
    leftTab: 'Übrig',
    usedTab: 'Verbraucht',
    left: (percent) => `${percent} % übrig`,
    used: (percent) => `${percent} % verbraucht`,
    refill: (percent, time) => `↻ +${percent} % in ${time}`,
    resets: (time) => `Reset in ${time}`,
    resetsNow: 'Reset jeden Moment',
    pace: { ahead: 'schneller als geplant', on: 'im Plan', under: 'unter Plan' },
    credits: (n) => `${n} ${plural(n, 'Reset-Guthaben', 'Reset-Guthaben')}`,
    account: (n) => `Konto ${n}`,
    none: 'Kein Anbieter meldet Abo-Limits.',
    needsAccess: 'Nutzungszugriff in T3 erlauben, um die Limits zu sehen.',
    unreadable: 'Limits nicht lesbar.',
    empty: 'Keine Limits gemeldet.',
    stale: 'Limits nicht aktualisiert. Letzter bekannter Stand.',
  },
});
