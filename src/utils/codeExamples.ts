export interface CodeExample {
  name: string;
  description: string;
  code: string;
}

export const codeExamples: CodeExample[] = [
  {
    name: "Basic Variables",
    description: "Variable declarations and simple operations",
    code: `const name = "JavaScript";
let count = 0;
count = count + 1;
const message = name + " count: " + count;
console.log(message);`,
  },
  {
    name: "Functions & Call Stack",
    description: "Function calls, returns, and call stack visualization",
    code: `function multiply(a, b) {
  return a * b;
}

function square(n) {
  return multiply(n, n);
}

const result = square(5);
console.log("Result:", result);`,
  },
  {
    name: "Closures",
    description: "Closures capturing outer scope variables",
    code: `function createCounter() {
  let count = 0;
  return function increment() {
    count = count + 1;
    return count;
  };
}

const counter = createCounter();
console.log(counter());
console.log(counter());
console.log(counter());`,
  },
  {
    name: "setTimeout & Event Loop",
    description: "How setTimeout interacts with the event loop",
    code: `console.log("Start");

setTimeout(function timer1() {
  console.log("Timeout 1");
}, 0);

setTimeout(function timer2() {
  console.log("Timeout 2");
}, 0);

console.log("End");`,
  },
  {
    name: "Promises & Microtasks",
    description: "Promise microtasks vs setTimeout macrotasks",
    code: `console.log("Start");

setTimeout(function timeout() {
  console.log("setTimeout");
}, 0);

Promise.resolve("Resolved!")
  .then(function onFulfilled(value) {
    console.log("Promise:", value);
  });

console.log("End");`,
  },
  {
    name: "Promise Chain",
    description: "Chained promise .then() callbacks",
    code: `console.log("Start");

Promise.resolve(1)
  .then(function step1(val) {
    console.log("Step 1:", val);
    return val + 1;
  })
  .then(function step2(val) {
    console.log("Step 2:", val);
    return val + 1;
  })
  .then(function step3(val) {
    console.log("Step 3:", val);
  });

console.log("End");`,
  },
  {
    name: "Async / Await",
    description: "Async functions with await expressions",
    code: `async function fetchUser() {
  console.log("Fetching user...");
  const user = await Promise.resolve("Alice");
  console.log("User:", user);
  return user;
}

console.log("Before");
fetchUser();
console.log("After");`,
  },
  {
    name: "Event Loop Quiz",
    description: "Classic event loop ordering puzzle",
    code: `console.log("1");

setTimeout(function timeout() {
  console.log("2");
}, 0);

Promise.resolve().then(function promise1() {
  console.log("3");
}).then(function promise2() {
  console.log("4");
});

console.log("5");`,
  },
];
