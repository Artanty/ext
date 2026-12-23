// Native-federation remote entry for ext/web-host (and web-ext side panel).
//
// ext: the host bundles this file (copied to remotes-dev/disc/src/index.jsx)
// with react/react-dom externalized to shared/ — one instance across remotes.
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./app.jsx";
import { CSS } from "./styles.js";

export function mount(el) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = createRoot(el);
  root.render(React.createElement(App));
  return () => {
    root.unmount();
    style.remove();
  };
}

if (typeof document !== "undefined" && document.getElementById("root")) {
  mount(document.getElementById("root"));
}
