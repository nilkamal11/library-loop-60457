import assert from 'node:assert/strict';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { compressed, current, previous } from './check-sample.mjs';
import { fill, prepare } from './build-pages.mjs';

function fixture() {
  const saved = JSON.parse(gunzipSync(compressed));
  return { ...saved, sourceStatus: saved.status, structuredSnapshot: saved.window };
}

test('publish just the public event fields and retain the previous comparison on a rerun', () => {
  const data = fixture();
  data.events[0].internal = 'extra';
  const { payload, prior } = prepare(data, current.date, { current, prior: previous });
  assert.equal(payload.events.length, 2483);
  assert.equal(payload.published, true);
  assert.equal(payload.events[0].internal, undefined);
  assert.equal(prior.date, previous.date);
});

test('stop publication if the feed is empty, stale or has unexpected links', () => {
  const data = fixture();
  assert.throws(() => prepare({ ...data, events: [] }, current.date), /No saved listings/);
  assert.throws(() => prepare({ ...data, health: 'stale' }, current.date), /stale/);
  assert.throws(() => prepare(data, current.end), /Wrong calendar window/);
  data.events[0].registrationUrl = 'file:///example';
  assert.throws(() => prepare(data, current.date), /public HTTPS/);
});

test('replace only the embedded data and keep event text out of executable markup', () => {
  const template = '<script type="application/octet-stream" id="payload">old</script><div>ok</div>';
  const text = JSON.stringify({ title: '</script> & stories' });
  const result = fill(template, 'payload', text);
  const value = result.match(/id="payload">([^<]+)<\/script>/)[1];
  assert.equal(gunzipSync(Buffer.from(value, 'base64')).toString(), text);
  assert.equal(result, template.replace('old', value));
  assert.throws(() => fill(template, 'audit', text), /Missing calendar section/);
});
