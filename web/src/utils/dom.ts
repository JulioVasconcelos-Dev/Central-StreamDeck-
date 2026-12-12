/** Central PWA - DOM Utilities */

export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: string | Node | (string | Node)[] = []
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") {
      el.className = value;
    } else if (key === "style") {
      Object.assign(el.style, value);
    } else if (key.startsWith("on") && typeof value === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else {
      el.setAttribute(key, value);
    }
  }

  const childArray = Array.isArray(children) ? children : [children];
  for (const child of childArray) {
    if (typeof child === "string") {
      el.appendChild(document.createTextNode(child));
    } else if (child instanceof Node) {
      el.appendChild(child);
    }
  }

  return el;
}

export function $(selector: string, root: Document | HTMLElement = document): HTMLElement | null {
  return root.querySelector(selector);
}

export function $$(selector: string, root: Document | HTMLElement = document): HTMLElement[] {
  return Array.from(root.querySelectorAll(selector));
}