// The two small inputs of a run that a typo could break: pages.json and the run date.

import { readFile } from 'node:fs/promises';

export async function loadConfig(path) {
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch {
    throw new Error(`Cannot read ${path}. Create it with a site name and a list of pages.`);
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${error.message}`);
  }
  if (typeof config.site !== 'string' || config.site.trim() === '') {
    throw new Error(`${path} needs a "site" name.`);
  }
  if (!Array.isArray(config.pages) || config.pages.length === 0) {
    throw new Error(`${path} needs a non-empty "pages" list.`);
  }
  for (const page of config.pages) {
    let url;
    try {
      url = new URL(page);
    } catch {
      throw new Error(`${path} lists a page that is not a web address: ${page}`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new Error(`${path} lists a page that is not http or https: ${page}`);
    }
  }
  return config;
}

// The run date is YYYY-MM-DD and a real day. With no argument it is today's date on this machine.
export function parseRunDate(argument, now = new Date()) {
  if (argument === undefined) {
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }
  const parsed = new Date(`${argument}T00:00:00Z`);
  const isRealDay = /^\d{4}-\d{2}-\d{2}$/.test(argument) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === argument;
  if (!isRealDay) {
    throw new Error(`The run date must be a real day written YYYY-MM-DD, not "${argument}".`);
  }
  return argument;
}
