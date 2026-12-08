import { git } from './git.mjs';

export function baseDoDiff(wt, base) {
  if (git(wt, ['remote', 'get-url', 'origin'], { permitirFalha: true }) === null) return base;
  git(wt, ['fetch', '-q', 'origin', base], { permitirFalha: true });
  return git(wt, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`], { permitirFalha: true }) === null ? base : `origin/${base}`;
}
