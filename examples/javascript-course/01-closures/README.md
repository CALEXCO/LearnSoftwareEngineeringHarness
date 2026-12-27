# Closures: run only once

Complete `once` in `once.js`. It receives a function and returns another one that calls it only the first time. After that, it returns the first result again.

```js
const connect = once((name) => `connected to ${name}`);
connect("users"); // "connected to users"
connect("orders"); // "connected to users"
```

- The first call passes all its arguments to the original function.
- The original function is never called twice, even if its result is `undefined`.
- Two functions created with `once` do not share anything.
- `once` does not call the original function by itself.
