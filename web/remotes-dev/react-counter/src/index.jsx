import React from 'react';
const { useState } = React;
import { createRoot } from 'react-dom/client';

const first = globalThis.__sharedReact;
const same = first !== undefined && first === React;
if (first === undefined) globalThis.__sharedReact = React;

export function mount(el) {
  function Counter() {
    const [n, setN] = useState(0);
    return (
      <div>
        <h3>counter</h3>
        <p data-singleton-check>{same ? `same instance as first remote ✓ (react ${React.version})` : `first remote to load (react ${React.version})`}</p>
        <button onClick={() => setN(n + 1)}>clicked {n} times</button>
      </div>
    );
  }
  createRoot(el).render(<Counter />);
}

// this remote answers the notes remote's echo over featBus
window.featBus && window.featBus.serve('remote/notes/echo', (payload) => ({ echoed: payload }));
