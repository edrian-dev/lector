export interface ContentScriptEntry {
  matches: string[];
  js: string[];
  css: string[];
  run_at: 'document_start' | 'document_end' | 'document_idle';
  all_frames: boolean;
}

export interface ExtensionManifest {
  manifest_version: 3;
  name: string;
  version: string;
  description: string;
  permissions: string[];
  host_permissions: string[];
  background: { service_worker: string; type: 'module' };
  options_ui: { page: string; open_in_tab: boolean };
  content_scripts: ContentScriptEntry[];
}

export interface ManifestOptions {
  /** Development builds additionally run on the local fixture page. */
  dev: boolean;
}

// The whole origin is matched on purpose: the site is a single-page app, so a
// book can be reached without a document load and the script must already be
// there. The script itself stays idle outside the book container.
const READER_MATCH = 'https://learning.oreilly.com/*';

// Chrome match patterns accept an explicit port. Keep in sync with
// scripts/serve.mjs.
const LOCAL_FIXTURE_MATCH = 'http://localhost:5179/*';

export function createManifest({ dev }: ManifestOptions): ExtensionManifest {
  return {
    manifest_version: 3,
    name: dev ? 'Lector (dev)' : 'Lector',
    version: '0.1.0',
    description: 'Look up English words while reading. Optional model: sends the word and its sentence to Anthropic.',
    // Saved words live in chrome.storage.local. Nothing else is asked for.
    permissions: ['storage'],
    // Only for the optional model, which is off until the user turns it on.
    host_permissions: ['https://api.anthropic.com/*'],
    // Owns the glossary, the dictionary and the saved words.
    background: { service_worker: 'background.js', type: 'module' },
    options_ui: { page: 'options.html', open_in_tab: true },
    content_scripts: [
      {
        matches: dev ? [READER_MATCH, LOCAL_FIXTURE_MATCH] : [READER_MATCH],
        js: ['content.js'],
        css: ['content.css'],
        run_at: 'document_idle',
        all_frames: false,
      },
    ],
  };
}
