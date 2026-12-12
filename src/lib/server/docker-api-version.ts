interface DockerVersionResponse {
	ApiVersion?: string;
}

interface DockerVersionTransport {
	getEnvironmentVersion: (envId: number) => Promise<DockerVersionResponse | null>;
	fetchTcp: (url: string) => Promise<Response>;
	fetchSocket: (socketPath: string, path: string) => Promise<Response>;
}

interface LocalDockerConnection {
	dockerHost: string | null | undefined;
	socketPath: string;
}

export async function negotiateDockerApiVersion(
	envId: number | null | undefined,
	connection: LocalDockerConnection,
	transport: DockerVersionTransport
): Promise<string | null> {
	try {
		let versionInfo: DockerVersionResponse | null;
		if (envId != null) {
			versionInfo = await transport.getEnvironmentVersion(envId);
		} else {
			const { dockerHost, socketPath } = connection;
			const response = dockerHost?.startsWith('tcp://')
				? await transport.fetchTcp(new URL('/version', dockerHost.replace(/^tcp:/, 'http:')).href)
				: await transport.fetchSocket(socketPath, '/version');
			if (!response.ok) {
				await response.arrayBuffer();
				return null;
			}
			versionInfo = await response.json() as DockerVersionResponse | null;
		}
		return typeof versionInfo?.ApiVersion === 'string' ? versionInfo.ApiVersion : null;
	} catch {
		return null;
	}
}
