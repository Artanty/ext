import React from 'react';
const { useState } = React;
import { createRoot } from 'react-dom/client';

// singleton proof: 'react' is externalized to the packaged shared/react.js at
// build time — if URL identity holds, the SECOND remote to load sees the SAME
// React object the first one stashed here.
const first = globalThis.__sharedReact;
const same = first !== undefined && first === React;
if (first === undefined) globalThis.__sharedReact = React;

export function mount(el) {
  function Notes() {
    const [items, setItems] = useState(['shared react: one instance?']);
    const [check, setCheck] = useState('pending…');
    React.useEffect(() => {
      setCheck(same ? `same instance as first remote ✓` : `first remote to load (react ${React.version})`);
    }, []);
    return (
      <div>
        <h3>notes</h3>
        <p data-singleton-check>{check}</p>
        <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
        <button onClick={() => setItems([...items, 'note ' + items.length])}>add</button>
        <p data-ping onClick={async () => {
          const r = await window.featBus.request('remote/notes/echo', { hello: 1 });
          setItems([...items, 'bus echo: ' + JSON.stringify(r)]);
        }}>send featBus request</p>
      </div>
    );
  }
  createRoot(el).render(<Notes />);
}
