const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const UA = "йцукенгшщзхїфівапролджєячсмитьбюґ";

// «ceryz» → «сукня»: частий випадок, коли забули перемкнути розкладку.
export const fixLayout = (text) => [...text.toLowerCase()].map((c) => UA[EN.indexOf(c)] ?? c).join("");

// Товари в базі названі українською, тож англійські слова шукаємо за їхніми відповідниками.
const ENGLISH = {
  dress: "сукн", skirt: "спідниц", corset: "корсет", vest: "жилет", top: "топ", jacket: "жакет", blazer: "піджак", trouser: "штан", pant: "штан", short: "шорт", blouse: "блуз", coat: "пальто", cape: "кейп", collar: "комір", dickey: "маніжк", peplum: "баск", suit: "костюм",
  black: "чорн", white: "біл", milky: "молочн", beige: "бежев", red: "червон", burgundy: "бордов", pink: "рожев", blue: "син", grey: "сір", gray: "сір", brown: "коричнев", olive: "оливков", yellow: "жовт", raspberry: "малинов", striped: "смужк", ivory: "айвор",
};
export const toUkrainian = (term) => ENGLISH[term] ?? ENGLISH[term.replace(/s$/, "")] ?? ENGLISH[term.replace(/es$/, "")] ?? term;

// У довших кириличних словах відкидаємо закінчення: «сукні» знайде «сукня», «чорна» знайде «чорний».
export function searchTerms(text) {
  return text.toLowerCase().split(/[\s,.;:«»"()/]+/).filter(Boolean).slice(0, 6).map((word) => {
    if (!/[а-яіїєґ]/.test(word) || word.length < 5) return word;
    return word.slice(0, word.length > 6 ? -2 : -1);
  });
}
