import { createRequire } from "node:module";

export const requireFromTest = createRequire(import.meta.url);

export function loadDist(relativePath) {
	return requireFromTest(`../dist/${relativePath}`);
}

export function createOperationContext(params = {}, response) {
	if (arguments.length < 2) response = { ok: true };
	const requests = [];
	const context = {
		getNodeParameter(name, _index, fallback) {
			if (Object.prototype.hasOwnProperty.call(params, name)) return params[name];
			return arguments.length >= 3 ? fallback : undefined;
		},
		helpers: {
			async httpRequestWithAuthentication(credentialName, options) {
				requests.push({ credentialName, options });
				if (response instanceof Error) throw response;
				return typeof response === "function" ? response(options) : response;
			},
		},
	};
	return { context, requests };
}

export function createLoadOptionsContext({ params = {}, response = [] } = {}) {
	const requests = [];
	const context = {
		getNodeParameter(name, fallback) {
			return Object.prototype.hasOwnProperty.call(params, name) ? params[name] : fallback;
		},
		helpers: {
			async httpRequestWithAuthentication(credentialName, options) {
				requests.push({ credentialName, options });
				if (response instanceof Error) throw response;
				return typeof response === "function" ? response(options) : response;
			},
		},
	};
	return { context, requests };
}

export function createExecuteContext({
	items = [{ json: {} }],
	params = [],
	response = { id: 1 },
	error,
	continueOnFail = false,
	node,
} = {}) {
	const requests = [];
	const context = {
		getInputData() {
			return items;
		},
		getNodeParameter(name, index, fallback) {
			const itemParams = params[index] || {};
			if (Object.prototype.hasOwnProperty.call(itemParams, name)) return itemParams[name];
			return arguments.length >= 3 ? fallback : undefined;
		},
		getNode() {
			return (
				node || {
					id: "node-1",
					name: "Arca",
					type: "arca",
					typeVersion: 1,
					position: [0, 0],
					parameters: {},
				}
			);
		},
		continueOnFail() {
			return continueOnFail;
		},
		helpers: {
			async httpRequestWithAuthentication(credentialName, options) {
				requests.push({ credentialName, options });
				if (arguments.length > 2) throw new Error("Unexpected extra httpRequestWithAuthentication arguments");
				if (error) throw error;
				return typeof response === "function" ? response(options) : response;
			},
		},
	};
	return { context, requests };
}
