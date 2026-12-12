import yaml from 'js-yaml';

type ComposeDocument = Record<string, unknown>;
type ParseFailure = { ok: false; error: string };
type LoadYaml = (content: string) => unknown;

function isMapping(value: unknown): value is ComposeDocument {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseComposeYaml(content: string, load: LoadYaml = yaml.load):
	{ ok: true; document: ComposeDocument } | ParseFailure {
	try {
		const value = load(content);
		if (value === undefined) return { ok: true, document: {} };
		if (!isMapping(value) ||
			(value.services !== undefined &&
				(!isMapping(value.services) || !Object.values(value.services).every(isMapping)))) {
			return { ok: false, error: 'Expected a Compose mapping with complete service definitions.' };
		}
		return { ok: true, document: value };
	} catch (error) {
		const reason = error instanceof yaml.YAMLException ? error.reason : '';
		return {
			ok: false,
			error: reason.startsWith('merge keys exceeded maxTotalMergeKeys')
				? 'This file exceeds the YAML merge-key limit.'
				: 'Could not parse the complete Compose YAML.'
		};
	}
}

export function dumpComposeYaml(document: ComposeDocument): string {
	return yaml.dump(document, {
		indent: 2,
		lineWidth: -1,
		// Compose's YAML reader resolves some plain scalars differently from js-yaml.
		// Quote string values so an unrelated graph edit cannot change their types.
		forceQuotes: true,
		// Keep references instead of expanding aliased values during serialization.
		noRefs: false
	});
}

export function parseComposeMetadata(content: string, load?: LoadYaml):
	{ ok: true; name: string | null; serviceCount: number } | ParseFailure {
	const parsed = parseComposeYaml(content, load);
	if (!parsed.ok) return parsed;
	const { name, services } = parsed.document;
	return {
		ok: true,
		name: typeof name === 'string' ? name.trim() : null,
		serviceCount: isMapping(services) ? Object.keys(services).length : 0
	};
}
