/** Tests for DOM utilities */

import { createElement, $, $$ } from "./dom";

describe("dom utilities", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  describe("createElement", () => {
    it("creates element with tag", () => {
      const el = createElement("div");
      expect(el.tagName).toBe("DIV");
    });

    it("sets attributes", () => {
      const el = createElement("button", { id: "test", "data-value": "123" });
      expect(el.id).toBe("test");
      expect(el.getAttribute("data-value")).toBe("123");
    });

    it("sets class", () => {
      const el = createElement("span", { class: "foo bar" });
      expect(el.className).toBe("foo bar");
    });

    it("sets style object", () => {
      const el = createElement("div", { style: { color: "red", display: "flex" } });
      expect(el.style.color).toBe("red");
      expect(el.style.display).toBe("flex");
    });

    it("adds text content", () => {
      const el = createElement("p", {}, "Hello world");
      expect(el.textContent).toBe("Hello world");
    });

    it("adds child nodes", () => {
      const child = createElement("span", {}, "child");
      const el = createElement("div", {}, child);
      expect(el.children.length).toBe(1);
      expect(el.firstChild).toBe(child);
    });

    it("adds multiple children", () => {
      const el = createElement("div", {}, [
        createElement("span", {}, "a"),
        "text",
        createElement("span", {}, "b"),
      ]);
      expect(el.children.length).toBe(2);
      expect(el.textContent).toBe("atextb");
    });
  });

  describe("$", () => {
    it("finds element by selector", () => {
      document.body.innerHTML = `<div id="root"><span class="target"></span></div>`;
      const el = $(".target");
      expect(el).not.toBeNull();
      expect(el?.className).toBe("target");
    });

    it("returns null if not found", () => {
      const el = $(".nonexistent");
      expect(el).toBeNull();
    });

    it("searches within root", () => {
      document.body.innerHTML = `<div id="a"><span></span></div><div id="b"><span></span></div>`;
      const root = document.getElementById("a")!;
      const el = $("span", root);
      expect(el).not.toBeNull();
      expect(el?.parentElement?.id).toBe("a");
    });
  });

  describe("$$", () => {
    it("finds all matching elements", () => {
      document.body.innerHTML = `<div><span class="x"></span><span class="x"></span></div>`;
      const els = $$(".x");
      expect(els.length).toBe(2);
    });

    it("returns empty array if none", () => {
      const els = $$(".none");
      expect(els).toEqual([]);
    });
  });
});