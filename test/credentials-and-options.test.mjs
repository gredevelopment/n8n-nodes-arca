import assert from "node:assert/strict";
import test from "node:test";
import { createLoadOptionsContext, loadDist } from "./helpers.mjs";

const { baseUrl } = loadDist("nodes/Arca/baseUrl.js");
const { ArcaApi } = loadDist("credentials/ArcaApi.credentials.js");
const { Arca } = loadDist("nodes/Arca/Arca.node.js");

test("base URL targets the public Arca API v1", () => {
	assert.equal(baseUrl, "https://api.getarca.app/api/v1");
});

test("ArcaApi credential defines password auth header and connection test request", () => {
	const credential = new ArcaApi();

	assert.equal(credential.name, "arcaApi");
	assert.equal(credential.displayName, "Arca API");
	assert.ok(credential.documentationUrl.startsWith("https://"));
	assert.equal(credential.properties.length, 1);

	const apiKey = credential.properties[0];
	assert.equal(apiKey.name, "apiKey");
	assert.equal(apiKey.type, "string");
	assert.equal(apiKey.default, "");
	assert.equal(apiKey.typeOptions.password, true);

	assert.deepEqual(credential.authenticate, {
		type: "generic",
		properties: {
			headers: {
				Authorization: "=Bearer {{$credentials.apiKey}}",
			},
		},
	});
	assert.deepEqual(credential.test, {
		request: {
			url: "https://api.getarca.app/api/v1/me",
			method: "GET",
		},
	});
	assert.equal(credential.test.request.url, `${baseUrl}/me`);
});

test("getWorkspaces loads options through the Arca credential", async () => {
	const { context, requests } = createLoadOptionsContext({
		response: [
			{ id: 7, name: "Acme" },
			{ id: 9, name: "Beta" },
		],
	});
	const node = new Arca();

	const options = await node.methods.loadOptions.getWorkspaces.call(context);

	assert.deepEqual(options, [
		{ name: "Acme", value: 7 },
		{ name: "Beta", value: 9 },
	]);
	assert.equal(requests.length, 1);
	assert.equal(requests[0].credentialName, "arcaApi");
	assert.deepEqual(requests[0].options, {
		method: "GET",
		url: `${baseUrl}/workspaces`,
		json: true,
	});
});

test("getWorkspaces returns an empty list for non-array responses", async () => {
	const { context } = createLoadOptionsContext({ response: { data: [{ id: 1, name: "Acme" }] } });
	const node = new Arca();
	assert.deepEqual(await node.methods.loadOptions.getWorkspaces.call(context), []);
});

for (const [loader, path, response] of [
	["getFolders", "folders", [{ id: 101, name: "Roadmap" }]],
	["getLists", "lists", [{ id: 201, name: "Sprint" }]],
	["getStatuses", "statuses", [{ id: 301, name: "In progress" }]],
	["getLabels", "labels", [{ id: 401, name: "Bug" }]],
]) {
	test(`${loader} loads workspace-scoped options from the expected endpoint`, async () => {
		const { context, requests } = createLoadOptionsContext({
			params: { workspaceId: 11 },
			response,
		});
		const node = new Arca();

		const options = await node.methods.loadOptions[loader].call(context);

		assert.deepEqual(
			options,
			response.map((item) => ({ name: item.name, value: item.id })),
		);
		assert.equal(requests.length, 1);
		assert.equal(requests[0].credentialName, "arcaApi");
		assert.deepEqual(requests[0].options, {
			method: "GET",
			url: `${baseUrl}/workspaces/11/${path}`,
			json: true,
		});
	});

	test(`${loader} returns an empty list without a workspace ID`, async () => {
		for (const workspaceId of [undefined, 0, ""]) {
			const { context, requests } = createLoadOptionsContext({
				params: workspaceId === undefined ? {} : { workspaceId },
				response,
			});
			const node = new Arca();
			assert.deepEqual(await node.methods.loadOptions[loader].call(context), []);
			assert.equal(requests.length, 0);
		}
	});

	test(`${loader} returns an empty list for non-array responses`, async () => {
		const { context, requests } = createLoadOptionsContext({
			params: { workspaceId: 11 },
			response: { data: response },
		});
		const node = new Arca();
		assert.deepEqual(await node.methods.loadOptions[loader].call(context), []);
		assert.equal(requests.length, 1);
	});
}
