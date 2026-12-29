import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isVideo, videoId, videoUrl } from '../src/lib/video.ts'

test('knows the addresses of YouTube videos, without what tracks the person', () => {
  for (const [address, video] of [
    ['https://youtu.be/abc-DEF_123?si=tracking', 'abc-DEF_123'],
    ['https://youtu.be/abc-DEF_123?si=tracking&t=42', 'abc-DEF_123?t=42'],
    ['http://www.youtube.com/watch?v=abc-DEF_123&t=42s&list=x', 'abc-DEF_123?t=42'],
    ['https://m.youtube.com/watch?app=desktop&v=abc-DEF_123&t=0', 'abc-DEF_123'],
    ['https://youtube.com/shorts/abc-DEF_123?feature=share', 'abc-DEF_123'],
    ['https://www.youtube-nocookie.com/embed/abc-DEF_123?start=7', 'abc-DEF_123?t=7'],
  ]) {
    assert.equal(videoId(address), video, address)
    assert.ok(isVideo(video))
  }
})

test('refuses every other address', () => {
  for (const address of [
    '',
    'youtu.be/abc-DEF_123',
    'https://youtu.be/',
    'https://youtu.be/short',
    'https://youtu.be/abc-DEF_1234',
    'https://www.youtube.com/@channel',
    'https://www.youtube.com/watch',
    'https://youtube.com.example.com/watch?v=abc-DEF_123',
    'https://example.com/youtu.be/abc-DEF_123',
    'javascript:alert(1)',
    'intent://youtu.be/abc-DEF_123',
  ]) {
    assert.equal(videoId(address), null, address)
  }
})

test('an exercise without a video leads to a search', () => {
  assert.equal(videoUrl('Row', 'abc-DEF_123?t=42'), 'https://youtu.be/abc-DEF_123?t=42')
  assert.equal(videoUrl('Clean & press'), 'https://www.youtube.com/results?search_query=Clean%20%26%20press%20exercise%20how%20to')
})
