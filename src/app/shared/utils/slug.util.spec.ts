import { generateSlug } from './slug.util';

describe('generateSlug', () => {
  it.each([
    ['Café com Código!', 'cafe-com-codigo'],
    ['  Meetup:  Angular & RxJS  ', 'meetup-angular-rxjs'],
    ['São João — 2026', 'sao-joao-2026'],
    ['C++ Day', 'c-day'],
    ['Hack Night 2026', 'hack-night-2026'],
  ])('%j vira %j', (nome, slug) => {
    expect(generateSlug(nome)).toBe(slug);
  });
});
