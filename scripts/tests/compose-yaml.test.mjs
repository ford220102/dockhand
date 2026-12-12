import assert from 'node:assert/strict';
import test from 'node:test';
import yaml from 'js-yaml';
import { dumpComposeYaml, parseComposeMetadata, parseComposeYaml } from '../../src/lib/utils/compose-yaml.ts';

const source = `name: explicit-project
services:
  app:
    image: alpine:latest
    environment:
      SOMEVAR: '1_000'
      OTHER: '007'
      LITERAL: 'yes'
    deploy:
      replicas: 2
`;

test('unrelated graph edit keeps scalar strings quoted and numeric values numeric', () => {
	const parsed = parseComposeYaml(source);
	assert.equal(parsed.ok, true);
	if (!parsed.ok) return;
	const services = parsed.document.services;
	const saved = dumpComposeYaml({
		...parsed.document,
		services: { ...services, worker: { image: 'alpine:latest' } }
	});

	assert.match(saved, /SOMEVAR: '1_000'/);
	assert.match(saved, /OTHER: '007'/);
	assert.match(saved, /LITERAL: 'yes'/);
	assert.match(saved, /replicas: 2/);
	const reloaded = parseComposeYaml(saved);
	assert.deepEqual(reloaded, {
		ok: true,
		document: {
			...parsed.document,
			services: { ...services, worker: { image: 'alpine:latest' } }
		}
	});
});

test('parse failure exposes no document, does not retry, and scanner has no invented metadata', () => {
	const errors = [
		[new yaml.YAMLException('merge keys exceeded maxTotalMergeKeys (10000)'), 'This file exceeds the YAML merge-key limit.'],
		[new yaml.YAMLException('ordinary parser error'), 'Could not parse the complete Compose YAML.']
	];
	for (const [failure, error] of errors) {
		let attempts = 0;
		const mockLoad = () => {
			attempts++;
			throw failure;
		};
		assert.deepEqual(parseComposeYaml(source, mockLoad), { ok: false, error });
		assert.equal(attempts, 1);
		assert.deepEqual(parseComposeMetadata(source, mockLoad), { ok: false, error });
		assert.equal(attempts, 2);
	}
	assert.equal(parseComposeYaml('services:\n  unfinished:').ok, false);
	assert.deepEqual(parseComposeMetadata(source), { ok: true, name: 'explicit-project', serviceCount: 1 });
	assert.deepEqual(parseComposeMetadata('services: {}'), { ok: true, name: null, serviceCount: 0 });
});
