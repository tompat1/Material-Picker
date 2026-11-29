const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");

function createFeedsContext({ initialFeeds = [] } = {}) {
  const elements = new Map();
  function getElement(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        innerHTML: "",
        hidden: false,
        classList: {
          _classes: new Set(),
          add(c) { this._classes.add(c); },
          remove(c) { this._classes.delete(c); },
          contains(c) { return this._classes.has(c); },
          toggle(c, val) { if (val) this.add(c); else this.remove(c); },
        },
      });
    }
    return elements.get(id);
  }

  // Pre-create known elements
  getElement("feedsStatus");
  getElement("feedsRepairBanner");
  getElement("feedsPanel");

  const saved = new Map([["material-picker:feeds", JSON.stringify({
    feeds: initialFeeds,
    folders: [],
    items: [],
  })]]);

  const context = vm.createContext({
    document: {
      body: { dataset: {} },
      addEventListener() {},
      querySelector: (selector) => {
        if (selector === "#feedsStatus") return getElement("feedsStatus");
        if (selector === "#feedsRepairBanner") return getElement("feedsRepairBanner");
        if (selector === "#feedsPanel") return getElement("feedsPanel");
        return null;
      },
      querySelectorAll: () => [],
    },
    window: {
      clearTimeout,
      setTimeout,
      matchMedia: () => ({ matches: false }),
    },
    localStorage: {
      getItem: (key) => saved.get(key) || null,
      setItem: (key, value) => saved.set(key, value),
    },
    crypto,
    URL,
    Intl,
    console,
    setTimeout,
    clearTimeout,
    confirm: () => true,
  });

  const source = fs.readFileSync(require.resolve("../public/rss-desk.js"), "utf8");
  vm.runInContext(`${source}\n
    globalThis.testHarness = {
      paintFeedHealth,
      setFeedStatus,
      state: feedState,
      getStatusNode: () => document.querySelector("#feedsStatus"),
      getBannerNode: () => document.querySelector("#feedsRepairBanner"),
      startEdit: (id) => {
        editingRepairFeedId = id;
        paintFeedHealth();
      },
    };
  `, context);

  return context.testHarness;
}

test("broken feeds render into feedsRepairBanner and not into feedsStatus in the header", () => {
  const harness = createFeedsContext({
    initialFeeds: [
      { id: "feed-1", title: "Apple News Podcast", url: "https://example.com/pod", status: "broken" },
      { id: "feed-2", title: "The Games", url: "https://example.com/games", status: "dead" },
    ],
  });

  harness.paintFeedHealth();

  const statusNode = harness.getStatusNode();
  const bannerNode = harness.getBannerNode();

  // feedsStatus in the header sort row must remain empty and free of repair markup
  assert.equal(statusNode.innerHTML, "");
  assert.equal(statusNode.classList.contains("is-warn"), false);

  // feedsRepairBanner displays the alert message and action buttons
  assert.equal(bannerNode.hidden, false);
  assert.match(bannerNode.innerHTML, /Apple News Podcast/);
  assert.match(bannerNode.innerHTML, /The Games/);
  assert.match(bannerNode.innerHTML, /data-resolve-feed="feed-1"/);
  assert.match(bannerNode.innerHTML, /data-edit-feed-url="feed-2"/);
  assert.match(bannerNode.innerHTML, /data-delete-feed="feed-2"/);
});

test("when all feeds are healthy feedsRepairBanner is hidden and empty", () => {
  const harness = createFeedsContext({
    initialFeeds: [
      { id: "feed-1", title: "Apple News Podcast", url: "https://example.com/pod" },
    ],
  });

  harness.paintFeedHealth();

  const bannerNode = harness.getBannerNode();
  assert.equal(bannerNode.hidden, true);
  assert.equal(bannerNode.innerHTML, "");
});

test("clicking edit on a dead feed displays the inline URL replacement form", () => {
  const harness = createFeedsContext({
    initialFeeds: [
      { id: "feed-2", title: "TouchArcade", url: "https://toucharcade.com/feed", status: "dead" },
    ],
  });

  harness.paintFeedHealth();
  const bannerNode = harness.getBannerNode();

  // Initially shows TouchArcade with Edit URL and Remove buttons
  assert.match(bannerNode.innerHTML, /Could not resolve TouchArcade/);
  assert.match(bannerNode.innerHTML, /data-edit-feed-url="feed-2"/);
  assert.match(bannerNode.innerHTML, /data-delete-feed="feed-2"/);

  // Switch to editing state
  harness.startEdit("feed-2");
  assert.match(bannerNode.innerHTML, /data-repair-form="feed-2"/);
  assert.match(bannerNode.innerHTML, /data-repair-input="feed-2"/);
  assert.match(bannerNode.innerHTML, /value="https:\/\/toucharcade\.com\/feed"/);
  assert.match(bannerNode.innerHTML, /Test &amp; Save/);
  assert.match(bannerNode.innerHTML, /data-cancel-edit-url/);
});
