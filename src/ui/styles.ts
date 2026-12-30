export const STYLES = `
:host { all: initial; }

.dialog, .card, .toast {
  --bg: #ffffff;
  --fg: #1d2127;
  --muted: #565e6b;
  --line: #d3d8e0;
  --accent: #1d5fd1;
  --accent-bg: #e8f0fd;
  --mark: #ffe39a;
  --badge-bg: #fff1cc;
  --badge-fg: #6b4a00;
  --problem: #a3261b;
  color-scheme: light;
}
.dialog[data-theme='dark'], .card[data-theme='dark'], .toast[data-theme='dark'] {
  --bg: #21252c;
  --fg: #eceff4;
  --muted: #aeb6c2;
  --line: #3d444f;
  --accent: #8ab4ff;
  --accent-bg: #2c3a55;
  --mark: #6d5410;
  --badge-bg: #4a3a0d;
  --badge-fg: #ffe39a;
  --problem: #ffb4a9;
  color-scheme: dark;
}
.dialog {
  position: fixed;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(420px, calc(100vw - 16px));
  max-height: min(360px, calc(100vh - 16px));
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.22);
  font: 14px/1.45 system-ui, sans-serif;
  text-align: left;
  animation: appear 0.12s ease-out;
}
@keyframes appear { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .dialog { animation: none; } }

:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

header {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 6px 8px 6px 14px;
  border-bottom: 1px solid var(--line);
}
.heading { display: flex; flex: 1; flex-wrap: wrap; align-items: baseline; gap: 6px 10px; min-width: 0; }
h2 { margin: 0; font-size: 16px; overflow-wrap: anywhere; }
.facts { display: contents; }
.close {
  border: 0;
  border-radius: 6px;
  padding: 2px 9px;
  background: transparent;
  color: var(--muted);
  font: 20px/1.2 system-ui, sans-serif;
  cursor: pointer;
}
.close:hover { background: var(--accent-bg); color: var(--fg); }

.body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 8px 14px 10px; }
p { margin: 0 0 6px; overflow-wrap: anywhere; }
.sentence { color: var(--muted); }
mark { border-radius: 3px; padding: 0 2px; background: var(--mark); color: var(--fg); font-weight: 600; }

section { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.origin { margin: 0; color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
h3 { margin: 0 0 4px; font-size: 14px; }
.note, .category, footer { color: var(--muted); font-size: 12px; }
.badge { display: inline-block; border-radius: 4px; padding: 1px 6px; background: var(--badge-bg); color: var(--badge-fg); font-size: 12px; }

.sense {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin: 0 0 4px;
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.gloss { color: var(--muted); font-size: 12px; font-style: italic; }
.gloss::before { content: '('; }
.gloss::after { content: ')'; }
.source { margin-top: 6px; }
summary { width: fit-content; color: var(--accent); cursor: pointer; }
.sense[aria-checked='true'] { border-color: var(--accent); background: var(--accent-bg); }
.status:empty { display: none; }
/* Kept in the tree while empty, so that what appears in it is announced. */
.model { color: var(--muted); font-size: 12px; }
.model:empty { margin: 0; }
footer { margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--line); }
footer p { margin: 0; }
a { color: var(--accent); }

.saved:empty, .save:empty { display: none; }
.saved-item, .save { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.saved-item p { margin: 0 0 4px; white-space: pre-wrap; }
.kicker { color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.problem { color: var(--problem); font-size: 12px; }
.problem:empty { display: none; }
label { display: block; margin-bottom: 6px; color: var(--muted); font-size: 12px; }
textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: 2px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--bg);
  color: var(--fg);
  font: 14px/1.4 system-ui, sans-serif;
  resize: vertical;
}
.row, .actions { display: flex; gap: 8px; align-items: center; }
.actions { flex: none; justify-content: space-between; padding: 6px 14px; border-top: 1px solid var(--line); }
.action {
  border: 1px solid var(--accent);
  border-radius: 6px;
  padding: 3px 12px;
  background: var(--accent-bg);
  color: var(--fg);
  font: inherit;
  cursor: pointer;
}
.action[hidden] { display: none; }
.action:disabled { opacity: 0.6; cursor: default; }
.link { margin-left: auto; border: 0; padding: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; cursor: pointer; }

.card {
  position: fixed;
  box-sizing: border-box;
  width: max-content;
  max-width: min(300px, calc(100vw - 16px));
  overflow: hidden;
  padding: 7px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.2);
  font: 13px/1.4 system-ui, sans-serif;
  text-align: left;
  pointer-events: none;
}
.card p { margin: 0; white-space: pre-wrap; }

.toast {
  position: fixed;
  right: 16px;
  bottom: 16px;
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  color: var(--fg);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.2);
  font: 13px/1.4 system-ui, sans-serif;
  pointer-events: none;
}
.toast:empty { padding: 0; border: 0; box-shadow: none; }

.actions { flex-wrap: wrap; }
.actions .link { margin-left: 0; }
.actions .link:last-child { margin-left: auto; }
input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: 2px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--bg);
  color: var(--fg);
  font: 14px/1.4 system-ui, sans-serif;
}
input[readonly] { color: var(--muted); }
.row { flex-wrap: wrap; }
.glossary-editor:empty { display: none; }
.recognised { margin-top: 8px; border-top: 1px solid var(--line); padding-top: 8px; }
.recognised ul { margin: 0 0 6px; padding-left: 18px; }
.found { margin-bottom: 4px; }
.found summary { width: auto; color: var(--fg); }
.senses { margin: 4px 0 6px 12px; }
.copied { color: var(--muted); font-size: 12px; }
.offscreen { position: absolute; left: -9999px; }

/* With the model on: the card and the states before it. */
.dialog[data-vista] {
  --bg: #ffffff;
  --fg: #16181d;
  --muted: #5b6170;
  --soft: #3f4553;
  --line: #dde0e7;
  --accent: #3447c9;
  --on-accent: #ffffff;
  --accent-bg: #e6e9fb;
  --category-fg: #2a3aa8;
  --register-bg: #eef0f3;
  --register-fg: #3f4553;
  --quote-bg: #f4f5f8;
  --bar: #e6e8ed;
  --bar-soft: #eef0f3;
  --button-line: #c9cdd6;
  width: min(400px, calc(100vw - 16px));
  /* Taller than the other tooltips: usage and examples should not hide below a scroll. */
  max-height: min(640px, calc(100vh - 16px));
  border-radius: 14px;
}
.dialog[data-vista][data-theme='dark'] {
  --bg: #1c1f26;
  --fg: #f1f2f5;
  --muted: #a9afbd;
  --soft: #c4c9d4;
  --line: #343946;
  --accent: #b7c0ff;
  --on-accent: #14172e;
  --accent-bg: #2b3266;
  --category-fg: #d3d9ff;
  --register-bg: #2a2e38;
  --register-fg: #d5d9e2;
  --quote-bg: #262a33;
  --bar: #2a2e38;
  --bar-soft: #262a33;
  --button-line: #4a5161;
}
.dialog[data-vista] header { align-items: flex-start; padding: 14px 10px 10px 20px; }
.dialog[data-vista] h2 { font-size: 28px; font-weight: 600; line-height: 34px; }
.dialog[data-vista] .close { flex: none; width: 44px; height: 44px; margin-top: -8px; }
.dialog[data-vista] .body { padding: 12px 20px 16px; }
.dialog[data-vista='tarjeta'] .sentence { display: none; }
.dialog[data-vista] .model { margin: 0; color: var(--soft); font-size: 14px; line-height: 20px; }
.pronunciation { color: var(--muted); font-size: 14px; }
.chips { display: flex; flex-basis: 100%; flex-wrap: wrap; gap: 8px; padding-top: 4px; }
.chip { padding: 4px 10px; border-radius: 999px; font-size: 12px; line-height: 16px; }
.category-chip { background: var(--accent-bg); color: var(--category-fg); font-weight: 600; }
.register-chip { background: var(--register-bg); color: var(--register-fg); font-weight: 500; }

.vocab-card, .block, .failure { display: flex; flex-direction: column; }
.vocab-card { gap: 16px; }
.block { gap: 8px; }
.vocab-card p, .failure p { margin: 0; }
.translation { font-size: 20px; font-weight: 600; line-height: 28px; }
.definition, .in-context { color: var(--soft); line-height: 20px; }
.meaning-block .definition { margin-top: 4px; }
.label { margin: 0; color: var(--muted); font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.quote { display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 10px; background: var(--quote-bg); }
.excerpt { font-size: 15px; line-height: 22px; }
.excerpt mark { background: #ffe08a; color: #16181d; font-weight: inherit; }
.use { line-height: 20px; }
.use strong, .example strong { font-weight: 600; }
.example .en { font-size: 15px; line-height: 22px; }
.example .es { margin-top: 2px; color: var(--muted); line-height: 20px; }
.card-foot { display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--line); padding-top: 14px; }
.generated { color: var(--muted); font-size: 12px; line-height: 18px; }

.card-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.card-actions button, .model-area > .toggle {
  min-height: 44px;
  margin: 0;
  padding: 0 16px;
  border: 0;
  border-radius: 10px;
  font: 600 14px system-ui, sans-serif;
  cursor: pointer;
}
.card-actions button:focus-visible { outline-offset: 2px; }
.card-actions .action { display: flex; align-items: center; gap: 8px; background: var(--accent); color: var(--on-accent); }
.card-actions .action[hidden] { display: none; }
/* A bookmark, without loading an image. */
.card-actions .action::before {
  content: '';
  width: 10px;
  height: 14px;
  background: currentColor;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 70%, 0 100%);
}
.card-actions .secondary { border: 1px solid var(--button-line); background: var(--bg); color: var(--fg); }
.card-actions .toggle, .model-area > .toggle { align-self: flex-start; padding: 0 12px; background: transparent; color: var(--accent); text-decoration: none; }

.failure { gap: 14px; }
.failure-title { font-size: 15px; font-weight: 600; line-height: 22px; }
.failure-detail { margin-top: 4px; color: var(--soft); line-height: 20px; }

.skeleton { display: flex; flex-direction: column; gap: 10px; margin: 12px 0; }
.bar { height: 14px; border-radius: 6px; background: var(--bar-soft); }
.bar.chip { width: 96px; height: 24px; padding: 0; border-radius: 999px; background: var(--bar); }
.bar.title { width: 70%; height: 22px; background: var(--bar); }
.bar.wide { width: 86%; }
.bar.half { width: 60%; }
@media (prefers-reduced-motion: no-preference) { .skeleton { animation: pulse 1.2s ease-in-out infinite alternate; } }
@keyframes pulse { to { opacity: 0.55; } }
`;
