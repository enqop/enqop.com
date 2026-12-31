/** What rundiff prints for one real update, shortened. The whole output is in its README. */
export const output = `1 package changed since your last commit: 631 lines of JavaScript.
"node run.cjs" runs 45 of them, in 1 package.

qs 6.14.0 → 6.14.1  45 lines of 631
  lib/utils.js
        ⋯ in combine
    243 -     return [].concat(a, b);
    281 + var combine = function combine(a, b, arrayLimit, plainObjects) {
    290 +     var result = [].concat(a, b);
    291 +     if (result.length > arrayLimit) {
    292 +         return markOverflow(arrayToObject(result, …), result.length - 1);`;
