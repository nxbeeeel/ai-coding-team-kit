// Small file helpers shared by the setup scripts.

import { copyFileSync, constants, lstatSync } from 'node:fs';

export const exists = (path) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

export function backUp(path) {
  for (let n = 1; ; n++) {
    const copy = `${path}.bak${n === 1 ? '' : n}`;
    if (exists(copy)) continue;
    copyFileSync(path, copy, constants.COPYFILE_EXCL);
    return copy;
  }
}
