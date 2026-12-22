// duel-log-export-import.js — JSON export / import of a full duel log,
// with hash verification on import (recomputed hash must match the log).
import { hashDuelLog, assertDuelInvariants } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 1);
}
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/v1') throw new Error('not a botarena-duel-log/v1 file');
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) throw new Error(`hash mismatch: file ${log.hash}, recomputed ${recomputed}`);
  const errs = assertDuelInvariants(log);
  if (errs.length) throw new Error('log breaks duel rules: ' + errs.join(', '));
  return log;
}
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${log.seed}-${log.shortHash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
