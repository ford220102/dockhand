import assert from 'node:assert/strict';
import test from 'node:test';
import { negotiateDockerApiVersion } from '../../src/lib/server/docker-api-version.ts';

const socketPath = '/tmp/dockhand-fake-test.sock';
const socketConnection = { dockerHost: undefined, socketPath };

function mockTransport() {
	const requests = [];
	return {
		requests,
		transport: {
			getEnvironmentVersion: async (id) => {
				requests.push(['environment', id]);
				if (id !== 7) throw new Error('No environment');
				return { ApiVersion: '1.42' };
			},
			fetchTcp: async (url) => {
				requests.push(['tcp', url]);
				return Response.json({ ApiVersion: '1.43' });
			},
			fetchSocket: async (path, endpoint) => {
				requests.push(['socket', path, endpoint]);
				return Response.json({ ApiVersion: '1.44' });
			}
		}
	};
}

test('omitted ID negotiates over the configured TCP connection', async () => {
	const { requests, transport } = mockTransport();
	const connection = { dockerHost: 'tcp://docker.example.test:2375/', socketPath };
	assert.equal(await negotiateDockerApiVersion(undefined, connection, transport), '1.43');
	assert.deepEqual(requests, [['tcp', 'http://docker.example.test:2375/version']]);
});

test('omitted or null ID uses the default Unix socket when TCP is not configured', async () => {
	for (const id of [undefined, null]) {
		const { requests, transport } = mockTransport();
		assert.equal(await negotiateDockerApiVersion(id, socketConnection, transport), '1.44');
		assert.deepEqual(requests, [['socket', socketPath, '/version']]);
	}
});

test('explicit environment ID uses only environment routing', async () => {
	const { requests, transport } = mockTransport();
	assert.equal(await negotiateDockerApiVersion(7, socketConnection, transport), '1.42');
	assert.deepEqual(requests, [['environment', 7]]);
});

test('explicit invalid ID never falls back to local Docker', async () => {
	for (const id of [0, -1, 999]) {
		const { requests, transport } = mockTransport();
		assert.equal(await negotiateDockerApiVersion(id, socketConnection, transport), null);
		assert.deepEqual(requests, [['environment', id]]);
	}
});

test('failed or unusable local version responses return null', async () => {
	for (const response of [
		new Response('daemon unavailable', { status: 503 }),
		new Response('invalid JSON'),
		Response.json({ ApiVersion: 144 })
	]) {
		const { transport } = mockTransport();
		transport.fetchSocket = async () => response;
		assert.equal(await negotiateDockerApiVersion(undefined, socketConnection, transport), null);
		assert.equal(response.bodyUsed, true);
	}
});
