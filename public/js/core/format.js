const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function formatNumber(value, decimals = 2) {
  if (!Number.isFinite(value)) return '∞';
  if (value < 0) return '-' + formatNumber(-value, decimals);
  if (value < 1000) {
    return value < 100 && !Number.isInteger(value)
      ? value.toFixed(1).replace(/\.0$/, '')
      : Math.floor(value).toString();
  }
  const tier = Math.min(Math.floor(Math.log10(value) / 3), SUFFIXES.length - 1);
  const scaled = value / Math.pow(10, tier * 3);
  if (tier >= SUFFIXES.length - 1 && scaled >= 1000) {
    return value.toExponential(2).replace('+', '');
  }
  return scaled.toFixed(decimals).replace(/\.?0+$/, '') + SUFFIXES[tier];
}

export function formatRate(value) {
  return `${formatNumber(value)}/s`;
}

export function formatTime(seconds) {
  seconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatPercent(multiplier) {
  return `${Math.round((multiplier - 1) * 100)}%`;
}
