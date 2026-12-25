/**
 * What is wrong with the words on the title, as the page draws them now: those of the save and of the
 * account stand over no button, not over the game's name and not over the build number, and all of them
 * can be read. Empty when all is well. touch.mjs measures it on a phone, smoke.mjs in a small window
 * with a controller.
 */
export const titleWordFaults = (page) => page.evaluate(() => {
  const out = [], title = document.querySelector('#screen-title'), name = (e) => `"${e.textContent.slice(0, 24)}"`;
  const words = [...title.querySelectorAll('.save-notice, .hub-chip')], others = [...title.querySelectorAll('.list .btn, .shrine-logo, .build')];
  if (!title.querySelector('.save-notice')) out.push('there are no words');
  for (const w of words) {
    const a = w.getBoundingClientRect();
    if (a.top < 0 || a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || w.scrollHeight > w.clientHeight + 1) out.push(`${name(w)} is cut off`);
    for (const e of [...words, ...others]) {
      const b = e.getBoundingClientRect();
      if (e !== w && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${name(w)} is over ${name(e)}`);
    }
  }
  return out;
});
