#!/usr/bin/env node

const readline = require('readline');
const fs = require('fs');
const path = require('path');

const os = require('os');
const https = require('https');
const http = require('http');

// ── Color helpers ──────────────────────────────────────────────────────────────
const C = {
  magenta: (s) => `\x1b[35m${s}\x1b[0m`,
  bright: (s) => `\x1b[97m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  purple: (s) => `\x1b[38;5;141m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  reset: '\x1b[0m',
};

// ── JSON helpers ───────────────────────────────────────────────────────────────
function readJson(filePath) {
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { return {}; }
}

function writeJson(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
}

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// ── Platform paths ─────────────────────────────────────────────────────────────
const HOME = os.homedir();

function getVSCodeSettingsPath() {
  switch (process.platform) {
    case 'win32':
      return path.join(process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming'), 'Code', 'User', 'settings.json');
    case 'darwin':
      return path.join(HOME, 'Library', 'Application Support', 'Code', 'User', 'settings.json');
    default:
      return path.join(HOME, '.config', 'Code', 'User', 'settings.json');
  }
}

// ── Readline helper ────────────────────────────────────────────────────────────
function createRL() {
  return readline.createInterface({ input: process.stdin, output: process.stdout });
}

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

// ── HTTPS verification ─────────────────────────────────────────────────────────
function verifyConnection(apiKey) {
  return new Promise((resolve) => {
    const url = new URL('https://api.opuszen.shop/v1/models');
    const options = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname,
      method: 'GET',
      headers: { 'x-api-key': apiKey },
      timeout: 10000,
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });

    req.on('error', (err) => resolve({ status: 0, error: err.message }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'timeout' }); });
    req.end();
  });
}

// ── IDE configurators ──────────────────────────────────────────────────────────
function configureClaudeCodeCLI(apiKey) {
  const settingsPath = path.join(HOME, '.claude', 'settings.json');

  // settings.json
  const settings = readJson(settingsPath);
  deepMerge(settings, {
    env: {
      ANTHROPIC_AUTH_TOKEN: apiKey,
      ANTHROPIC_BASE_URL: 'https://api.opuszen.shop',
      // `[1m]` suffix on Opus tells Claude Code's /context this is a 1M-window
      // model. Claude Code strips it client-side before the request reaches the
      // proxy, so the proxy still sees a clean "Opus 4.7".
      ANTHROPIC_MODEL: 'Opus 4.8[1m]',
      ANTHROPIC_SMALL_FAST_MODEL: 'Haiku 4.5',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'Sonnet 4.6',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'Opus 4.8[1m]',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'Haiku 4.5',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    hasCompletedOnboarding: true,
  });
  writeJson(settingsPath, settings);
  console.log(`  ${C.purple('\u2713')} Wrote ${C.magenta(settingsPath)}`);
  // Web search & image analysis are built-in — no extra setup needed
}

function configureVSCodeClaude(apiKey) {
  configureClaudeCodeCLI(apiKey);
  console.log(`  ${C.purple('i')} VS Code Claude extension uses the same config as Claude Code CLI.`);
}

function configureCursor(apiKey) {
  // Web search & image analysis are built-in — no extra setup needed
  console.log(`  ${C.purple('i')} For API routing, open Cursor Settings > Models > Add OpenAI-compatible model with base URL: ${C.bold('https://api.opuszen.shop/v1')}`);
}

function configureWindsurf(apiKey) {
  // Web search & image analysis are built-in — no extra setup needed
  console.log(`  ${C.purple('i')} For API routing, open Windsurf Settings > AI Provider and set base URL: ${C.bold('https://api.opuszen.shop/v1')}`);
}

function configureCline(apiKey) {
  const settingsPath = getVSCodeSettingsPath();
  const existing = readJson(settingsPath);
  deepMerge(existing, {
    'cline.apiProvider': 'anthropic',
    'cline.anthropicBaseUrl': 'https://api.opuszen.shop/v1',
    'cline.apiKey': apiKey,
  });
  writeJson(settingsPath, existing);
  console.log(`  ${C.purple('\u2713')} Wrote ${C.magenta(settingsPath)}`);
}

function configureRooCode(apiKey) {
  const settingsPath = getVSCodeSettingsPath();
  const existing = readJson(settingsPath);
  deepMerge(existing, {
    'roo-cline.apiProvider': 'anthropic',
    'roo-cline.anthropicBaseUrl': 'https://api.opuszen.shop/v1',
    'roo-cline.apiKey': apiKey,
  });
  writeJson(settingsPath, existing);
  console.log(`  ${C.purple('\u2713')} Wrote ${C.magenta(settingsPath)}`);
}

// ── IDE registry ───────────────────────────────────────────────────────────────
const IDES = [
  { id: 1, name: 'Claude Code (CLI)', configure: configureClaudeCodeCLI },
  { id: 2, name: 'VS Code (Claude Extension)', configure: configureVSCodeClaude },
  { id: 3, name: 'Cursor', configure: configureCursor },
  { id: 4, name: 'Windsurf', configure: configureWindsurf },
  { id: 5, name: 'Cline (VS Code Extension)', configure: configureCline },
  { id: 6, name: 'Roo Code (VS Code Extension)', configure: configureRooCode },
];

// ── Main ───────────────────────────────────────────────────────────────────────
async function main() {
  const rl = createRL();

  // 1. Banner
  console.log('');
  console.log(C.magenta('\u2554\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2557'));
  console.log(C.magenta('\u2551') + C.bold('        \u2726 Opus Zen 2.0 Setup                ') + C.magenta('\u2551'));
  console.log(C.magenta('\u255A\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u255D'));
  console.log('');

  // 2. API key prompt
  let apiKey = '';
  while (!apiKey.trim()) {
    apiKey = await ask(rl, C.bold('Enter your Opus Zen 2.0 API key: '));
    if (!apiKey.trim()) {
      console.log(C.red('\u2717 API key cannot be empty. Please try again.'));
    }
  }
  apiKey = apiKey.trim();
  console.log('');

  // 3. IDE selection
  console.log(C.bold('Select IDEs to configure (space-separated numbers, or \'a\' for all):\n'));
  for (const ide of IDES) {
    console.log(`  ${C.purple('[' + ide.id + ']')} ${ide.name}`);
  }
  console.log('');

  const choice = await ask(rl, C.bold('Your choice: '));
  console.log('');

  let selectedIds;
  if (choice.trim().toLowerCase() === 'a') {
    selectedIds = IDES.map((ide) => ide.id);
  } else {
    selectedIds = choice
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => n >= 1 && n <= IDES.length);
  }

  if (selectedIds.length === 0) {
    console.log(C.yellow('\u26A0 No valid IDEs selected. Exiting.'));
    rl.close();
    process.exit(0);
  }

  // 4. Configure each selected IDE
  const selectedIDEs = IDES.filter((ide) => selectedIds.includes(ide.id));

  for (const ide of selectedIDEs) {
    console.log(C.bold(`\nConfiguring ${C.magenta(ide.name)}...`));
    try {
      ide.configure(apiKey);
    } catch (err) {
      console.log(`  ${C.red('\u2717')} Failed to configure ${ide.name}: ${err.message}`);
    }
  }

  console.log('');

  // 5. Verify connection
  console.log(C.bold('Verifying connection to Opus Zen 2.0 API...'));
  const result = await verifyConnection(apiKey);

  if (result.status === 200) {
    console.log(`  ${C.purple('\u2713')} Connected \u2014 API key is valid.`);
  } else if (result.status > 0) {
    console.log(`  ${C.yellow('\u26A0')} HTTP ${result.status} \u2014 the server responded, but the key may be invalid.`);
  } else {
    console.log(`  ${C.yellow('\u26A0')} Could not reach the API (${result.error}). Check your network and try again.`);
  }

  // 6. Summary
  console.log('');
  console.log(C.purple('\u2554\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2557'));
  console.log(C.purple('\u2551') + C.bold('  \u2713 Setup complete!                       ') + C.purple('\u2551'));
  console.log(C.purple('\u2551') + '  Restart your IDE(s) to apply.           ' + C.purple('\u2551'));
  console.log(C.purple('\u255A\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u255D'));
  console.log('');

  rl.close();
}

main().catch((err) => {
  console.error(C.red(`\nFatal error: ${err.message}`));
  process.exit(1);
});
