import { describe, expect, it } from 'vitest';
import { createManifest } from '../../src/manifest';

const PROD_MATCH = 'https://learning.oreilly.com/*';
const DEV_MATCH = 'http://localhost:5179/*';

describe('createManifest', () => {
  describe('production', () => {
    const manifest = createManifest({ dev: false });

    it('is a Manifest V3 document', () => {
      expect(manifest.manifest_version).toBe(3);
    });

    it('requests storage, the one host of the optional model, and nothing else', () => {
      expect(manifest.permissions).toEqual(['storage']);
      expect(manifest.host_permissions).toEqual(['https://api.anthropic.com/*']);
      expect(manifest).not.toHaveProperty('optional_permissions');
      expect(manifest).not.toHaveProperty('optional_host_permissions');
    });

    it('opens the options page in a tab', () => {
      expect(manifest.options_ui).toEqual({ page: 'options.html', open_in_tab: true });
    });

    it('declares a single content script limited to the reader origin', () => {
      expect(manifest.content_scripts).toHaveLength(1);
      expect(manifest.content_scripts[0]?.matches).toEqual([PROD_MATCH]);
    });

    it('never matches the local fixture page', () => {
      expect(JSON.stringify(manifest)).not.toContain('localhost');
    });

    it('runs the dictionary in a module service worker', () => {
      expect(manifest.background).toEqual({ service_worker: 'background.js', type: 'module' });
    });

    it('exposes no packaged file to web pages', () => {
      expect(manifest).not.toHaveProperty('web_accessible_resources');
    });

    it('injects the bundle and the highlight style into the top frame at document idle', () => {
      const script = manifest.content_scripts[0];
      expect(script?.js).toEqual(['content.js']);
      expect(script?.css).toEqual(['content.css']);
      expect(script?.run_at).toBe('document_idle');
      expect(script?.all_frames).toBe(false);
    });
  });

  describe('development', () => {
    const manifest = createManifest({ dev: true });

    it('matches the reader origin and the local fixture page', () => {
      expect(manifest.content_scripts[0]?.matches).toEqual([PROD_MATCH, DEV_MATCH]);
    });

    it('requests the same single permission and host', () => {
      expect(manifest.permissions).toEqual(['storage']);
      expect(manifest.host_permissions).toEqual(['https://api.anthropic.com/*']);
    });

    it('is distinguishable from the production build by name', () => {
      expect(manifest.name).not.toBe(createManifest({ dev: false }).name);
    });
  });

  it('returns a fresh object on every call', () => {
    const first = createManifest({ dev: false });
    first.content_scripts[0]?.matches.push('https://example.invalid/*');
    expect(createManifest({ dev: false }).content_scripts[0]?.matches).toEqual([PROD_MATCH]);
  });
});
