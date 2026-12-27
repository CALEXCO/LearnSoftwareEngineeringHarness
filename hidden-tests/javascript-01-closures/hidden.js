import { check, end, expect, fail } from "./harness.js";
import { once } from "./once.js";

function wrap(fn) {
  const wrapped = once(fn);
  if (typeof wrapped !== "function") { fail(`once must return a function, and it returned ${wrapped}`); }
  return wrapped;
}

check("returns the result of the first call", () => {
  expect('the first call, with "a"', "hello a", wrap((name) => `hello ${name}`)("a"));
});
check("repeats the first result", () => {
  const wrapped = wrap((n) => n * 2);
  wrapped(1);
  expect("the second call, with 5, after calling with 1", 2, wrapped(5));
});
check("passes all the arguments", () => {
  expect("the arguments received after calling with 1, 2, 3", [1, 2, 3], wrap((...all) => all)(1, 2, 3));
});
check("does not call twice a function that returns undefined", () => {
  let calls = 0;
  const wrapped = wrap(() => { calls++; });
  wrapped();
  wrapped();
  expect("times that the original function was called", 1, calls);
});
check("two functions do not share their result", () => {
  const a = wrap(() => "a");
  const b = wrap(() => "b");
  a();
  expect("the second function", "b", b());
});
check("does not call the function too early", () => {
  let calls = 0;
  wrap(() => { calls++; });
  expect("times that the original function was called by once", 0, calls);
});
end();
