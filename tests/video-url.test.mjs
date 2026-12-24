import test from "node:test";
import assert from "node:assert/strict";
import { youtubeEmbedUrl } from "../video-url.js";

test("accepts supported HTTPS YouTube URL formats", () => {
  const expected = "https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0";
  for (const url of [
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk",
    "https://youtube.com/live/abcdefghijk",
    "https://m.youtube.com/shorts/abcdefghijk",
    "https://www.youtube-nocookie.com/embed/abcdefghijk"
  ]) assert.equal(youtubeEmbedUrl(url), expected);
});

test("rejects non-YouTube hosts and unsafe or malformed URLs", () => {
  for (const url of [
    "https://youtube.com.evil.example/watch?v=abcdefghijk",
    "https://evil-youtube.com/watch?v=abcdefghijk",
    "http://youtube.com/watch?v=abcdefghijk",
    "javascript:alert(1)",
    "https://example.com/video",
    "https://youtube.com/watch?v=short",
    "https://youtube.com:8443/watch?v=abcdefghijk",
    "https://user:pass@youtube.com/watch?v=abcdefghijk",
    "not a url"
  ]) assert.equal(youtubeEmbedUrl(url), null);
});
