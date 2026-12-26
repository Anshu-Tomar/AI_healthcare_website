import { open } from '../testing';
import { Agenda } from './agenda';

describe('Agenda', () => {
  const show = (...topics: string[]) =>
    open(Agenda, { items: topics.map((topic) => ({ time: '', topic })) });

  it('shows a card with a number for every topic, and a time only if there is one', async () => {
    const items = [
      { time: '', topic: 'Intro' },
      { time: '20-35 min', topic: 'Project' },
    ];
    const { page, texts } = await open(Agenda, { items });
    expect(texts('li p')).toEqual(['Intro', '20-35 min Project']);
    expect(texts('li text')).toEqual(['1', '2']);
    expect(page.querySelectorAll('.mono')).toHaveLength(1);
  });

  it.each([
    [1, [0]],
    [2, [68, 0]],
    [6, [68, 58, 48, 38, 28, 0]],
  ])('%i topics: each tube is fuller than the one before, the last is full', async (n, levels) => {
    const { page } = await show(...Array(n).fill('Topic'));
    const blood = [...page.querySelectorAll('.blood')];
    expect(blood.map((e) => e.parentElement!.getAttribute('transform'))).toEqual(
      levels.map((level) => `translate(0 ${level})`),
    );
  });

  it.each([
    [1, 1, 1],
    [4, 4, 4],
    [5, 3, 5],
    [7, 4, 7],
    [8, 4, 4],
    [9, 3, 5],
    [12, 4, 6],
  ])('%i topics: %i in a row on tablets, %i on computers', async (n, medium, wide) => {
    const { page } = await show(...Array(n).fill('Communication skills'));
    const style = page.querySelector('ol')!.style;
    expect([style.getPropertyValue('--medium'), style.getPropertyValue('--wide')]).toEqual([
      String(medium),
      String(wide),
    ]);
  });

  it('makes the cards wider when a word is very long', async () => {
    const { page } = await show('Read an electrocardiogram', ...Array(6).fill('Topic'));
    const style = page.querySelector('ol')!.style;
    expect(style.getPropertyValue('--medium')).toBe('3');
    expect(style.getPropertyValue('--wide')).toBe('4');
  });
});
