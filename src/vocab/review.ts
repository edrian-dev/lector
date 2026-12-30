// "Repaso": one card at a time over what is due today. The moment of every
// question and answer is this page's clock.
import { localDate, nextDue } from '../core/review/leitner';
import { inScope, type Row } from '../core/review/vocab';
import { send } from '../shared/store-messages';
import { el } from '../ui/render';
import { button, byId, contextParagraph, dateElement, type View } from './shared';

interface Session {
  ids: string[];
  at: number;
  knew: number;
  missed: number;
}

export interface Review {
  /** A new round over what is due now. `focus` moves the keyboard to it. */
  start(focus?: boolean): Promise<void>;
  /** The stored words changed, here or elsewhere. */
  sync(): void;
  stop(): void;
}

export function startReview({ rows, scope, attempt }: View): Review {
  const card = byId('card');
  const announce = byId('announce');
  let session: Session | null = null;
  let revealed = false;
  let busy = false;
  let shown = '';
  let sequence = 0;

  const rowOf = (id: string | undefined) => rows().find((row) => row.entrada.id === id);
  const current = () => (session ? rowOf(session.ids[session.at]) : undefined);
  const placeOf = (row: Row) => row.places.find((place) => inScope(place, scope())) ?? row.places[0]!;

  /** What the card on screen is made of. */
  const signature = (row: Row) => {
    const { termino, significado, nota } = row.entrada;
    const { aparicion, capitulo } = placeOf(row);
    return JSON.stringify([row.entrada.id, termino, significado, nota, aparicion.id, capitulo]);
  };

  function upcoming(): Node[] {
    const scoped = rows().filter((row) => row.places.some((place) => inScope(place, scope())));
    const next = nextDue(scoped.map((row) => row.progreso), new Date());
    return next ? [el('p', { class: 'next' }, 'Próximo repaso: ', dateElement(next))] : [];
  }

  function draw(): void {
    revealed = false;
    shown = '';
    if (!session) return card.replaceChildren();
    const row = current();
    if (!row) {
      const done = session.knew + session.missed;
      const content =
        done === 0
          ? [el('h2', {}, 'No hay tarjetas pendientes hoy'), ...upcoming()]
          : [
              el('h2', {}, 'Sesión terminada'),
              el('p', { class: 'summary' }, `Repasadas: ${done}. La sabías: ${session.knew}. No la sabías: ${session.missed}.`),
              ...upcoming(),
            ];
      card.replaceChildren(...content);
      announce.textContent = done === 0 ? 'No hay tarjetas pendientes hoy' : 'Sesión terminada';
      return;
    }
    shown = signature(row);
    const position = `${session.at + 1} de ${session.ids.length}`;
    card.replaceChildren(
      el('p', { class: 'muted progress' }, position),
      el('h2', { lang: 'en' }, row.entrada.termino),
      contextParagraph(placeOf(row)),
      el('div', { class: 'row' }, button('Mostrar respuesta', reveal, 'reveal')),
    );
    announce.textContent = `Tarjeta ${position}: ${row.entrada.termino}`;
  }

  function reveal(): void {
    const row = current();
    if (!row || revealed) return;
    revealed = true;
    const { significado, nota } = row.entrada;
    // Focus goes to the answer, not to a grading button: a second Enter or
    // Space must not grade the card.
    const back = el(
      'div',
      { class: 'answer', role: 'group', 'aria-label': 'Respuesta', tabindex: '-1' },
      el('p', { class: 'meaning' }, significado),
    );
    if (nota) back.append(el('p', { class: 'note' }, `Nota: ${nota}`));
    card.querySelector('.row')!.replaceWith(
      back,
      el(
        'div',
        { class: 'row' },
        button('No la sabía (1)', () => void grade(false)),
        button('La sabía (2)', () => void grade(true)),
      ),
    );
    back.focus();
  }

  async function grade(sabia: boolean): Promise<void> {
    const row = current();
    if (!session || !row || !revealed || busy) return;
    busy = true;
    const round = session;
    await attempt(async () => {
      await send({ type: 'review:answer', entradaId: row.entrada.id, sabia, now: new Date().toISOString() });
      // A new round may have started meanwhile (filters, or a new day).
      if (round !== session) return;
      round.at += 1;
      if (sabia) round.knew += 1;
      else round.missed += 1;
      prune();
      draw();
      card.querySelector<HTMLElement>('.reveal')?.focus();
    });
    busy = false;
  }

  /** Drops upcoming cards that were deleted or answered somewhere else. */
  function prune(): void {
    if (!session) return;
    const today = localDate(new Date());
    session.ids = [
      ...session.ids.slice(0, session.at),
      ...session.ids.slice(session.at).filter((id) => {
        const row = rowOf(id);
        return row !== undefined && today >= row.progreso.proximo;
      }),
    ];
  }

  async function start(focus = false): Promise<void> {
    const ticket = (sequence += 1);
    await attempt(async () => {
      const { cola } = await send({ type: 'review:get', now: new Date().toISOString() });
      if (ticket !== sequence) return;
      const inChosen = new Set(
        rows().filter((row) => row.places.some((place) => inScope(place, scope()))).map((row) => row.entrada.id),
      );
      session = { ids: cola.filter((id) => inChosen.has(id)), at: 0, knew: 0, missed: 0 };
      draw();
      // Ready for Space or Enter without tabbing to the card.
      if (focus) card.querySelector<HTMLElement>('.reveal')?.focus();
    });
  }

  function sync(): void {
    // The answer being written is this page's own.
    if (!session || busy) return;
    if (session.knew + session.missed === 0 && !current()) return void start();
    prune();
    const row = current();
    if ((row ? signature(row) : '') !== shown) draw();
  }

  document.addEventListener('keydown', (event) => {
    if (!session || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as Element;
    if (target.closest('input, select, textarea, a')) return;
    if (revealed && (event.key === '1' || event.key === '2')) {
      event.preventDefault();
      void grade(event.key === '2');
    } else if (!revealed && (event.key === ' ' || event.key === 'Enter') && !target.closest('button')) {
      // A focused button handles these keys by itself.
      event.preventDefault();
      reveal();
    }
  });

  return {
    start,
    sync,
    stop() {
      sequence += 1;
      session = null;
      draw();
    },
  };
}
