const { test, expect } = require("@playwright/test");

for (const width of [761, 800, 1180]) {
  test(`tablet navigation and Add video stay usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");

    const header = await page.locator(".mast").boundingBox();
    const addVideo = await page.locator("#addVideoButton").boundingBox();
    const search = await page.locator(".nav-search").boundingBox();
    const rail = await page.locator(".rail").boundingBox();
    expect(addVideo.y + addVideo.height).toBeLessThanOrEqual(search.y);
    expect(header.height).toBeLessThanOrEqual(80);
    expect(rail.height).toBeLessThanOrEqual(70);
    expect(rail.y + rail.height).toBeLessThanOrEqual(901);

    const labels = page.locator(".rail .nav-group label:visible");
    const rows = await labels.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().y)));
    expect(new Set(rows).size).toBe(1);

    if (width === 800) {
      await expect(page.locator(".mast")).toHaveScreenshot("tablet-mast.png");
      await expect(page.locator(".rail")).toHaveScreenshot("tablet-navigation.png");
    }

    await page.getByRole("button", { name: "Add video", exact: true }).first().click();
    await expect(page.locator("#addVideoDialog")).toBeVisible();
    await page.locator("#addVideoDialog button[aria-label='Close']").click();
    await expect(page.locator("#addVideoDialog")).not.toBeVisible();
  });
}

test("empty library action opens the import flow on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".empty-add-video").click();
  await expect(page.locator("#addVideoDialog")).toBeVisible();
});

test("tablet library search stays compact and opens suggestions below the field", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");

  const search = page.locator(".workspace-nav .nav-search");
  const searchBox = await search.boundingBox();
  expect(searchBox.width).toBeLessThanOrEqual(672);
  expect(searchBox.height).toBeLessThanOrEqual(48);
  expect(searchBox.y + searchBox.height).toBeLessThan(150);

  await page.locator("#searchFeedSuggest").evaluate((list) => {
    list.innerHTML = '<li role="option"><button type="button">Example feed</button></li>';
    list.hidden = false;
  });
  const suggestionBox = await page.locator("#searchFeedSuggest").boundingBox();
  expect(suggestionBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height);
  expect(suggestionBox.height).toBeLessThan(100);
});

for (const width of [320, 390]) {
  test(`feed filter pills stay on one row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.locator("#desk-feeds").evaluate((input) => {
      input.checked = true;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const pills = page.locator("#feedsSort > button");
    await expect(pills).toHaveCount(3);
    const boxes = await pills.evaluateAll((buttons) => buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { top: Math.round(box.top), right: box.right };
    }));

    expect(new Set(boxes.map(({ top }) => top)).size).toBe(1);
    expect(Math.max(...boxes.map(({ right }) => right))).toBeLessThanOrEqual(width);
    await expect(page.locator("#feedsDiscoverCta svg")).toBeVisible();
  });
}

test("feed discovery presents its three steps as plain text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("#feedsAddDialog").evaluate((dialog) => dialog.showModal());

  const steps = page.locator("#feedsDiscoverSteps > li");
  await expect(steps).toHaveText(["Choose topic", "Select feeds", "Pick folder"]);
  const presentation = await steps.evaluateAll((items) => items.map((item) => ({
    border: getComputedStyle(item).borderTopWidth,
    background: getComputedStyle(item).backgroundColor,
    arrow: getComputedStyle(item, "::before").content,
  })));

  expect(presentation.every(({ border }) => border === "0px")).toBe(true);
  expect(presentation.every(({ background }) => background === "rgba(0, 0, 0, 0)")).toBe(true);
  expect(presentation.slice(1).every(({ arrow }) => arrow.includes("→"))).toBe(true);
});

test("mobile topic pills expand to additional catalog topics and scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("#feedsAddDialog").evaluate((dialog) => dialog.showModal());
  await page.evaluate(() => loadDirectory());

  const topics = page.locator("#feedTopics");
  const toggle = page.locator("#feedTopicsToggle");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("data-direction", "down");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Add custom topic" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Design", exact: true })).toBeHidden();
  const compactSize = await topics.evaluate((element) => ({
    clientHeight: element.clientHeight,
    overflowY: getComputedStyle(element).overflowY,
  }));
  expect(compactSize.overflowY).toBe("auto");
  const [topicsBox, addBox] = await Promise.all([
    topics.boundingBox(),
    page.getByRole("button", { name: "Add custom topic" }).boundingBox(),
  ]);
  expect(addBox.y + addBox.height).toBeLessThanOrEqual(topicsBox.y + topicsBox.height);

  await toggle.click();
  await expect(toggle).toHaveAttribute("data-direction", "up");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Design", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "EVs & Auto", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Music", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Design", exact: true }).click();
  await expect(page.getByRole("button", { name: "Design", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Add custom topic" }).click();
  await page.locator("#feedTopicCustomInput").fill("Climate");
  await page.locator("#feedTopicCustomForm").getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Climate", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => page.evaluate(() => localStorage.getItem("material-picker:custom-feed-topics"))).toContain("Climate");
});

test("mobile feeds use a compact two-row header and slide panel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  const discover = page.getByRole("button", { name: "Discover", exact: true });
  const settings = page.getByRole("button", { name: "Feed settings" });
  const [headerBox, discoverBox, settingsBox] = await Promise.all([
    page.locator(".feeds-reeder-bar").boundingBox(),
    discover.boundingBox(),
    settings.boundingBox(),
  ]);
  expect(headerBox.height).toBeLessThanOrEqual(108);
  expect(Math.abs(discoverBox.y - settingsBox.y)).toBeLessThanOrEqual(1);
  expect(discoverBox.height).toBeGreaterThanOrEqual(44);
  expect(settingsBox.width).toBeGreaterThanOrEqual(44);
  expect(settingsBox.height).toBeGreaterThanOrEqual(44);
  expect(settingsBox.x + settingsBox.width).toBeLessThanOrEqual(headerBox.x + headerBox.width + 1);
  await expect(page.locator(".feeds-reeder-actions")).toHaveCSS("position", "static");
  await expect(page.locator("#feedsSortHint")).toHaveCSS("position", "absolute");
  await expect(discover).toHaveAttribute("aria-controls", "feedsAddDialog");
  await expect(settings).toHaveAttribute("aria-controls", "feedsAddDialog");

  const drawer = page.locator("#feedsAddDialog");
  await drawer.evaluate((dialog) => {
    dialog.dataset.mode = "discover";
    dialog.showModal();
  });
  await expect(drawer).toBeVisible();
  await expect.poll(async () => {
    const box = await drawer.boundingBox();
    return {
      right: Math.round(box.x + box.width),
      top: Math.round(box.y),
      height: Math.round(box.height),
    };
  }).toEqual({ right: 390, top: 0, height: 844 });
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).not.toBeVisible();
});

test("mobile feeds retain the horizontal shortcut rail", async ({ page }) => {
  await page.addInitScript(() => {
    const folders = ["AI", "Apple", "Film", "Music", "Gaming"].map((name, index) => ({
      id: `folder-${index + 1}`,
      name,
    }));
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: folders.map((folder) => ({
        id: `feed-${folder.id}`,
        title: `${folder.name} feed`,
        url: `https://${folder.id}.example/feed`,
        folderIds: [folder.id],
      })),
      folders,
      favoriteFolderIds: folders.map((folder) => folder.id),
      items: [],
      read: {},
      archived: {},
    }));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  const rail = page.locator("#feedsFavoriteTabs");
  await expect(rail).toBeVisible();
  await expect(rail.getByRole("button")).toHaveCount(6);
  const geometry = await rail.evaluate((element) => ({
    height: Math.round(element.getBoundingClientRect().height),
    scrollable: element.scrollWidth >= element.clientWidth,
    direction: getComputedStyle(element).flexDirection,
  }));
  expect(geometry.height).toBeLessThanOrEqual(54);
  expect(geometry.scrollable).toBe(true);
  expect(geometry.direction).toBe("row");
});

test("mobile article headers bound long author names", async ({ page }) => {
  const author = "A very long editorial collective name that must not cover the header controls";
  await page.addInitScript((savedAuthor) => {
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [{ id: "feed-1", title: "A feed title that remains visible", url: "https://feed.example/rss", folderIds: [] }],
      folders: [],
      favoriteFolderIds: [],
      items: [{
        id: "story-1",
        feedId: "feed-1",
        title: "A story",
        author: savedAuthor,
        url: "https://feed.example/story",
        publishedAt: "2026-11-06T10:00:00Z",
      }],
      read: {},
      archived: {},
    }));
  }, author);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator('[data-open-story="story-1"]').click();

  const title = page.locator("#feedsTitle");
  await expect(title).toBeVisible();
  const byline = page.locator(".feed-article-by");
  await expect(byline).toHaveText(author);
});

test("clicking the Feeds toolbar menu-item while reading an article returns to the full start page/list", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [
        { id: "feed-1", title: "Feber", url: "https://feber.example/feed", folderIds: ["tech"] },
        { id: "feed-2", title: "IndieWire", url: "https://indiewire.example/feed", folderIds: ["movies"] },
      ],
      folders: [{ id: "tech", name: "Tech" }, { id: "movies", name: "Movies" }],
      favoriteFolderIds: ["tech", "movies"],
      items: [
        { id: "story-1", feedId: "feed-1", title: "Mariah Carey blir Barbie igen", publishedAt: "2026-11-19T11:49:00Z" },
        { id: "story-2", feedId: "feed-2", title: "IndieWire Movie Post", publishedAt: "2026-11-19T10:00:00Z" },
      ],
      read: {},
      archived: {},
    }));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  // Open the article
  await page.locator('[data-open-story="story-1"]').click();
  await expect(page.locator("#feedsPanel")).toHaveClass(/is-article-view/);

  // Click on the Feeds toolbar item in the bottom navigation
  await page.locator('label[for="desk-feeds"]').click();

  // Feeds panel must exit article view and return to full list/start page
  await expect(page.locator("#feedsPanel")).not.toHaveClass(/is-article-view/);
  await expect(page.locator("#feedsTitle")).toHaveText("All");
  await expect(page.locator('[data-open-story="story-1"]')).toBeVisible();
  await expect(page.locator('[data-open-story="story-2"]')).toBeVisible();
});

test("feed filter descriptions follow the selected subject", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [{ id: "tech-feed", title: "Tech Feed", url: "https://tech.example/feed", folderIds: ["tech"] }],
      folders: [{ id: "tech", name: "Tech" }],
      favoriteFolderIds: ["tech"],
      items: [{ id: "tech-story", feedId: "tech-feed", title: "A tech story", publishedAt: "2026-10-31T10:00:00Z" }],
      read: { "tech-story": true },
      archived: {},
    }));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.getByRole("button", { name: "Show Tech feeds" }).click();

  const hint = page.locator("#feedsSortHint");
  await expect(hint).toHaveText("Tech posts, newest first. Read posts are muted.");
  await page.getByRole("button", { name: "Busiest" }).click();
  await expect(hint).toHaveText("Sources with the most posts in Tech first — based on this view.");
  await page.getByRole("button", { name: "Unread" }).click();
  await expect(hint).toHaveText("Unread posts from Tech, newest first.");
});

test("desktop YouTube subscription actions do not collide and Manage exposes channel controls", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("material-picker:v1", JSON.stringify({
      videos: [],
      collections: [],
      youtubeFavoriteChannels: ["UC111"],
      youtubeRemovedChannels: ["UC333"],
      youtubeSubFilter: "latest",
    }));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator("#desk-youtube").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.evaluate(() => {
    renderYouTubeHome({
      channels: [
        { id: "UC111", title: "Fstoppers", thumbnail: "" },
        { id: "UC222", title: "Duncan Rogoff | Learn Claude Code With A Very Long Channel Name", thumbnail: "" },
        { id: "UC333", title: "Hidden Channel", thumbnail: "" },
      ],
      subscriptions: [
        { channelId: "UC111", speaker: "Fstoppers", publishedAt: "2026-11-03T10:00:00Z", url: "https://example.test/1" },
        { channelId: "UC222", speaker: "Duncan Rogoff", publishedAt: "2026-11-02T10:00:00Z", url: "https://example.test/2" },
      ],
      playlists: [],
      liked: [],
      activity: [],
    });
  });

  const titleRow = page.locator(".yt-subs-header-left");
  const actionRow = page.locator(".yt-subs-header-actions");
  const [titleBox, actionBox] = await Promise.all([titleRow.boundingBox(), actionRow.boundingBox()]);
  expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(actionBox.y);

  const manage = page.locator("[data-youtube-manage-subs]");
  await expect(page.locator("[data-youtube-restore-subs]")).toHaveText("Restore (1)");
  await expect(page.locator('[data-youtube-sub-filter="latest"]')).toHaveCount(0);
  await expect(page.locator('[data-youtube-sub-filter="new"]')).toBeVisible();
  await expect(page.locator(".yt-channel-actions")).toHaveCount(0);
  await manage.click();
  await expect(page.locator("[data-youtube-manage-subs]")).toHaveText("Done");
  await expect(page.locator("[data-youtube-manage-subs]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-youtube-manage-subs]")).toBeFocused();
  await expect(page.locator(".yt-subs-manage-hint")).toBeVisible();
  await expect(page.locator(".yt-channel-actions").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(".yt-channel-name").first()).toHaveCSS("padding-right", "60.8px");

  const railBox = await page.locator(".yt-rail").boundingBox();
  const longChannelActions = page.locator('[data-channel-item-id="UC222"] .yt-channel-actions');
  const actionsBox = await longChannelActions.boundingBox();
  expect(actionsBox.x).toBeGreaterThanOrEqual(railBox.x);
  expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(railBox.x + railBox.width);

  const favouriteLongChannel = page.locator('[data-youtube-toggle-fav="UC222"]');
  const removeLongChannel = page.locator('[data-youtube-remove-channel="UC222"]');
  await expect(favouriteLongChannel).toBeVisible();
  await expect(removeLongChannel).toBeVisible();
  await favouriteLongChannel.click();
  await expect(page.locator('[data-youtube-toggle-fav="UC222"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-youtube-remove-channel="UC222"]').click();
  await expect(page.locator('[data-channel-item-id="UC222"]')).toHaveCount(0);
  await expect(page.locator("[data-youtube-restore-subs]")).toHaveText("Restore (2)");

  await page.locator("[data-youtube-manage-subs]").click();
  await expect(page.locator("[data-youtube-manage-subs]")).toHaveText("Manage");
  await expect(page.locator("[data-youtube-manage-subs]")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".yt-subs-manage-hint")).toHaveCount(0);
  await expect(page.locator(".yt-channel-actions")).toHaveCount(0);
});

test("desktop fullscreen player keeps a clear minimize control visible", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => {
    const shell = document.querySelector(".player-shell");
    const embed = document.querySelector("#embedPlayer");
    shell.dataset.mode = "embed";
    embed.setAttribute("src", "about:blank");
    window.__fullscreenHadUserActivation = false;
    shell.requestFullscreen = () => {
      window.__fullscreenHadUserActivation = navigator.userActivation.isActive;
      return Promise.resolve();
    };
    livePlayback = true;
    floatPlayBubble();
  });

  await page.locator("#playBubbleReturn").click();
  await expect.poll(() => page.evaluate(() => window.__fullscreenHadUserActivation)).toBe(true);

  const minimize = page.locator("#playerFullscreenExit");
  await expect(minimize).toBeVisible();
  await expect(minimize).toContainText("Minimize");
  await expect(minimize).toContainText("Esc");
  const box = await minimize.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs((box.x + box.width / 2) - 720)).toBeLessThanOrEqual(2);

  await minimize.click();
  await expect(page.locator("body")).not.toHaveClass(/is-player-fullscreen/);
  await expect(minimize).toBeHidden();
});

test("missing thumbnails use the Picker mark for each theme", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const fallback = document.createElement("span");
    fallback.id = "missing-thumbnail-test";
    fallback.className = "yt-thumb";
    fallback.innerHTML = '<img alt="" src="about:blank">';
    document.body.append(fallback);
    usePickerThumbnailFallback(fallback.querySelector("img"));
  });

  const fallback = page.locator("#missing-thumbnail-test");
  await expect(fallback).toHaveClass(/picker-thumbnail-fallback/);
  await expect(fallback.locator("img")).toHaveCount(0);

  const fallbackAsset = () => page.evaluate(() => (
    getComputedStyle(document.querySelector("#missing-thumbnail-test"), "::after").backgroundImage
  ));
  await expect.poll(fallbackAsset).toContain("picker-mark-dark.svg");

  await page.evaluate(() => document.documentElement.dataset.pickerTheme = "new-age");
  await expect.poll(fallbackAsset).toContain("picker-mark-light.svg");
});

test("mobile YouTube channel carousel responds to a native horizontal swipe", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const videos = Array.from({ length: 7 }, (_, index) => ({
    channelId: "UC_TOUCH",
    speaker: "Touch channel",
    title: `Carousel video ${index + 1}`,
    publishedAt: `2026-11-0${Math.min(index + 1, 9)}T10:00:00Z`,
    url: `https://example.test/touch-${index + 1}`,
  }));

  await page.route("**/api/youtube/channel?*", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ results: videos }),
  }));
  await page.goto("/");
  await page.locator("#desk-youtube").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.evaluate((channelVideos) => {
    renderYouTubeHome({
      channels: [{ id: "UC_TOUCH", title: "Touch channel", thumbnail: "" }],
      subscriptions: channelVideos,
      playlists: [],
      liked: [],
      activity: [],
    });
  }, videos);
  await expect(page.locator('[data-youtube-sub-filter="latest"]')).toHaveCount(0);
  await expect(page.locator('[data-youtube-sub-filter="new"]')).toBeVisible();
  await expect(page.locator(".yt-channel-actions")).toHaveCount(0);
  await page.locator('[data-youtube-channel="UC_TOUCH"]').first().evaluate((button) => button.click());
  await expect(page.locator("[data-youtube-manage-subs]")).toHaveText("Manage");
  await expect(page.locator(".yt-channel-actions")).toHaveCount(0);

  const track = page.locator(".yt-carousel-track");
  await expect(track).toBeVisible();
  await track.scrollIntoViewIfNeeded();
  await expect(track.locator(".yt-card-content").first()).toHaveCSS("touch-action", "auto");

  const next = page.locator(".yt-carousel-next");
  const nextBox = await next.boundingBox();
  expect(nextBox.width).toBeGreaterThanOrEqual(44);
  expect(nextBox.height).toBeGreaterThanOrEqual(44);
  expect(await next.evaluate((button) => getComputedStyle(button, "::after").display)).toBe("none");

  const box = await track.boundingBox();
  const startX = box.x + Math.min(box.width - 30, 250);
  const endX = box.x + 35;
  const y = box.y + Math.min(90, box.height / 3);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y }],
  });
  for (let step = 1; step <= 5; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: startX + ((endX - startX) * step) / 5, y }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await expect.poll(() => track.evaluate((element) => element.scrollLeft)).toBeGreaterThan(40);
  await context.close();
});

test("desktop article reader allows scrolling completely to the bottom of long posts", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });

  await page.addInitScript(() => {
    const paragraphs = Array.from({ length: 20 }, (_, i) => `Paragraph ${i + 1}: Detailed analysis of the topic.`).join("\n\n");
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [{ id: "feed-1", title: "IndieWire", url: "https://indiewire.example/feed", folderIds: [] }],
      folders: [],
      favoriteFolderIds: [],
      items: [{
        id: "story-1",
        feedId: "feed-1",
        title: "Test Long Article",
        publishedAt: "2026-11-10T22:00:00Z",
        summary: paragraphs,
      }],
      read: {},
      archived: {},
      starred: {},
    }));
  });

  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await page.locator(".feed-row").first().click();
  const reader = page.locator("#feedReader");
  await expect(reader).toBeVisible();

  await reader.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

  const actions = page.locator(".feed-article-actions");
  await expect(actions).toBeVisible();
  const actionsBox = await actions.boundingBox();
  expect(actionsBox.y + actionsBox.height).toBeLessThanOrEqual(800);
});

test("now playing header places back button and action buttons inline above full-width title", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => {
    window.selectVideo("summit-01", { originDesk: "youtube" });
  });

  const bar = page.locator("#nowPlayingBar");
  await expect(bar).toBeVisible();

  const backBtn = page.locator("#playerBack");
  await expect(backBtn).toBeVisible();
  await expect(backBtn).toContainText("My YouTube");

  const actions = page.locator(".now-playing-actions");
  await expect(actions).toBeVisible();

  const backBox = await backBtn.boundingBox();
  const actionsBox = await actions.boundingBox();
  const titleBox = await page.locator("#playerTitle").boundingBox();

  // Back button and action buttons are in the top bar inline (roughly same vertical position)
  expect(Math.abs(backBox.y - actionsBox.y)).toBeLessThan(15);
  // Back button is on the left, actions are on the right
  expect(backBox.x).toBeLessThan(actionsBox.x);

  // Title is positioned underneath the bar
  expect(titleBox.y).toBeGreaterThanOrEqual(backBox.y + backBox.height - 5);
  // Title spans the container width (wider than the actions)
  expect(titleBox.width).toBeGreaterThan(actionsBox.width);
});

test("sharing works for both feed posts and video posts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.addInitScript(() => {
    window.sharedCalls = [];
    navigator.share = async (data) => {
      window.sharedCalls.push(data);
      return Promise.resolve();
    };
    localStorage.setItem("material-picker:v1", JSON.stringify({
      videos: [{ id: "vid-1", title: "Test Video", url: "https://www.youtube.com/watch?v=123", speaker: "Test Channel" }],
      selectedId: "vid-1",
    }));
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [{ id: "feed-1", title: "Feber", url: "https://feber.example/feed", folderIds: [] }],
      folders: [],
      favoriteFolderIds: [],
      items: [{
        id: "post-123",
        feedId: "feed-1",
        title: "Mariah Carey blir Barbie igen",
        link: "https://feber.se/leksaker/mariah-carey/123",
        publishedAt: "2026-11-24T10:00:00Z",
        summary: "En ny docka har presenterats.",
      }],
      read: {},
      archived: {},
      starred: {},
    }));
  });

  await page.goto("/");

  // Test 1: Video post sharing from now-playing bar
  await page.evaluate(() => {
    window.selectVideo("vid-1", { originDesk: "youtube" });
  });

  const videoShareBtn = page.locator("#shareCurrentVideo");
  await expect(videoShareBtn).toBeVisible();
  await expect(videoShareBtn).toBeEnabled();
  await videoShareBtn.click();

  let calls = await page.evaluate(() => window.sharedCalls);
  expect(calls.length).toBe(1);
  expect(calls[0].title).toBe("Test Video");
  expect(calls[0].url).toBe("https://www.youtube.com/watch?v=123");

  // Test 2: Feed post sharing from article reader
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await page.locator(".feed-row").first().click();

  // Mobile top header share button
  const topShare = page.locator("#feedsArticleShare");
  await expect(topShare).toBeVisible();
  await topShare.click();

  calls = await page.evaluate(() => window.sharedCalls);
  expect(calls.length).toBe(2);
  expect(calls[1].title).toBe("Mariah Carey blir Barbie igen");
  expect(calls[1].url).toBe("https://feber.se/leksaker/mariah-carey/123");

  // In-article bottom action share button
  const actionShare = page.locator(".feed-article-actions [data-share-item]");
  await expect(actionShare).toBeVisible();
  await actionShare.click();

  calls = await page.evaluate(() => window.sharedCalls);
  expect(calls.length).toBe(3);
  expect(calls[2].title).toBe("Mariah Carey blir Barbie igen");
});

test("desktop feeds repair banner is a compact notification and does not cover the feed river", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });

  await page.addInitScript(() => {
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [
        { id: "feed-1", title: "TouchArcade", url: "https://toucharcade.example/feed", folderIds: [], status: "broken" },
        { id: "feed-2", title: "MacRumors", url: "https://macrumors.example/feed", folderIds: [] },
      ],
      folders: [],
      favoriteFolderIds: [],
      items: [{
        id: "post-1",
        feedId: "feed-2",
        title: "Apple News Update",
        link: "https://macrumors.example/story",
        publishedAt: "2026-11-30T00:00:00Z",
        summary: "Latest stories from today.",
      }],
      read: {},
      archived: {},
      starred: {},
    }));
  });

  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  const banner = page.locator("#feedsRepairBanner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Some feeds need a new address");
  await expect(banner).toContainText("TouchArcade");

  const bannerBox = await banner.boundingBox();
  // Banner should be a compact notification panel (under 160px tall), NOT covering the whole window
  expect(bannerBox.height).toBeLessThan(160);
  expect(bannerBox.width).toBeLessThanOrEqual(640);

  // The feed river below the banner should be visible and have plenty of vertical room
  const river = page.locator("#feedRiver");
  await expect(river).toBeVisible();
  const riverBox = await river.boundingBox();
  expect(riverBox.height).toBeGreaterThan(400);

  // The feed posts inside the river must be visible
  await expect(page.locator(".feed-row").first()).toBeVisible();
});

test("dead feed in repair banner allows editing url, testing and saving a replacement feed", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });

  await page.addInitScript(() => {
    localStorage.setItem("material-picker:feeds", JSON.stringify({
      feeds: [
        { id: "dead-1", title: "TouchArcade", url: "https://dead.example/feed", folderIds: [], status: "dead" },
      ],
      folders: [],
      favoriteFolderIds: [],
      items: [],
      read: {},
      archived: {},
      starred: {},
    }));
  });

  await page.goto("/");
  await page.locator("#desk-feeds").evaluate((input) => {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  const banner = page.locator("#feedsRepairBanner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Could not resolve TouchArcade");

  const editBtn = banner.locator("[data-edit-feed-url='dead-1']");
  const removeBtn = banner.locator("[data-delete-feed='dead-1']");
  await expect(editBtn).toBeVisible();
  await expect(editBtn).toHaveText("Edit URL");
  await expect(removeBtn).toBeVisible();

  // Click Edit URL to display inline input form
  await editBtn.click();
  const input = banner.locator("[data-repair-input='dead-1']");
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("https://dead.example/feed");

  const cancelBtn = banner.locator("[data-cancel-edit-url]");
  await expect(cancelBtn).toBeVisible();

  // Cancel reverts back to normal row
  await cancelBtn.click();
  await expect(input).not.toBeVisible();
  await expect(editBtn).toBeVisible();

  // Open edit again
  await editBtn.click();
  await expect(input).toBeVisible();

  // Test failed load first
  await page.route("**/api/rss?*invalid*", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ ok: false, error: "The feed could not be loaded." }),
  }));
  await input.fill("https://invalid.example/feed");
  const submitBtn = banner.locator(".feeds-repair-test-btn");
  await submitBtn.click();

  const errorMsg = banner.locator(".feeds-repair-edit-error");
  await expect(errorMsg).toBeVisible();
  await expect(errorMsg).toContainText("The feed could not be loaded");

  // Mock valid RSS feed endpoint
  await page.route("**/api/rss?*fresh*", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      ok: true,
      kind: "feed",
      feed: {
        title: "TouchArcade Fresh",
        url: "https://fresh.example/feed",
        items: [{
          id: "fresh-1",
          title: "Fresh TouchArcade Post",
          link: "https://fresh.example/post-1",
          publishedAt: new Date().toISOString(),
          summary: "Fresh article content.",
        }],
      },
    }),
  }));

  await input.fill("https://fresh.example/feed");
  await submitBtn.click();

  // Banner should now be hidden since dead feed was successfully repaired
  await expect(banner).toBeHidden();

  // Verify the saved state updated the feed's status to healthy and added the item
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("material-picker:feeds") || "{}"));
  const feed = stored.feeds.find((f) => f.id === "dead-1");
  expect(feed.url).toBe("https://fresh.example/feed");
  expect(feed.status).toBeUndefined();
});





