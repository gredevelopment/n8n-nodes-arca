import assert from "node:assert/strict";
import test from "node:test";
import { createExecuteContext, loadDist, requireFromTest } from "./helpers.mjs";

const { baseUrl } = loadDist("nodes/Arca/baseUrl.js");
const { Arca } = loadDist("nodes/Arca/Arca.node.js");
const { NodeApiError } = requireFromTest("n8n-workflow");

const responseBody = { routed: true };

const routeCases = [
	["user", "getCurrentUser", {}, "GET", "/me"],
	["workspace", "listWorkspaces", {}, "GET", "/workspaces"],
	["workspace", "getWorkspace", { workspaceId: 11 }, "GET", "/workspaces/11"],
	["workspace", "listWorkspaceMembers", { workspaceId: 11 }, "GET", "/workspaces/11/members"],
	["folder", "listFolders", { workspaceId: 11 }, "GET", "/workspaces/11/folders"],
	["folder", "createFolder", { workspaceId: 11, name: "Roadmap" }, "POST", "/folders"],
	["folder", "updateFolder", { folderIdToModify: 21, additionalFields: {} }, "PATCH", "/folders/21"],
	["folder", "deleteFolder", { folderIdToModify: 21 }, "DELETE", "/folders/21"],
	["list", "listLists", { workspaceId: 11 }, "GET", "/workspaces/11/lists"],
	["list", "createList", { workspaceId: 11, name: "Sprint" }, "POST", "/lists"],
	["list", "updateList", { listIdToModify: 31, additionalFields: {} }, "PATCH", "/lists/31"],
	["list", "deleteList", { listIdToModify: 31 }, "DELETE", "/lists/31"],
	["task", "listTasks", { workspaceId: 11 }, "GET", "/workspaces/11/tasks"],
	["task", "getTask", { taskId: 41 }, "GET", "/tasks/41"],
	["task", "createTask", { listId: 31, title: "Task" }, "POST", "/tasks"],
	["task", "updateTask", { taskId: 41, additionalFields: {} }, "PATCH", "/tasks/41"],
	["task", "deleteTask", { taskId: 41 }, "DELETE", "/tasks/41"],
	["status", "listStatuses", { workspaceId: 11 }, "GET", "/workspaces/11/statuses"],
	["status", "createStatus", { workspaceId: 11, name: "Done", category: "completed" }, "POST", "/statuses"],
	["status", "updateStatus", { statusId: 51, additionalFields: {} }, "PATCH", "/statuses/51"],
	["status", "deleteStatus", { statusId: 51, additionalFields: {} }, "DELETE", "/statuses/51"],
	["label", "listLabels", { workspaceId: 11 }, "GET", "/workspaces/11/labels"],
	["label", "createLabel", { workspaceId: 11, name: "Bug" }, "POST", "/labels"],
	["label", "updateLabel", { labelId: 61, additionalFields: {} }, "PATCH", "/labels/61"],
	["label", "deleteLabel", { labelId: 61 }, "DELETE", "/labels/61"],
	["comment", "listComments", { taskId: 41 }, "GET", "/tasks/41/comments"],
	["comment", "createComment", { taskId: 41, content: "Hello" }, "POST", "/tasks/41/comments"],
];

test("execute routes every resource and operation to its API request", async (t) => {
	const node = new Arca();

	for (const [resource, operation, params, method, path] of routeCases) {
		await t.test(`${resource}.${operation}`, async () => {
			const { context, requests } = createExecuteContext({
				params: [{ resource, operation, ...params }],
				response: responseBody,
			});

			const output = await node.execute.call(context);

			assert.deepEqual(output, [
				[{ json: responseBody, pairedItem: { item: 0 } }],
			]);
			assert.equal(requests.length, 1);
			assert.equal(requests[0].credentialName, "arcaApi");
			assert.equal(requests[0].options.method, method);
			assert.equal(requests[0].options.url, `${baseUrl}${path}`);
		});
	}
});

test("execute processes multiple items in order with per-item parameters and pairedItem", async () => {
	const node = new Arca();
	const { context, requests } = createExecuteContext({
		items: [{ json: { n: 0 } }, { json: { n: 1 } }],
		params: [
			{ resource: "workspace", operation: "getWorkspace", workspaceId: 11 },
			{ resource: "task", operation: "getTask", taskId: 41 },
		],
		response: (options) => ({ url: options.url }),
	});

	const output = await node.execute.call(context);

	assert.deepEqual(output, [
		[
			{ json: { url: `${baseUrl}/workspaces/11` }, pairedItem: { item: 0 } },
			{ json: { url: `${baseUrl}/tasks/41` }, pairedItem: { item: 1 } },
		],
	]);
	assert.deepEqual(
		requests.map((request) => request.options.url),
		[`${baseUrl}/workspaces/11`, `${baseUrl}/tasks/41`],
	);
});

test("execute returns an empty list when there are no input items", async () => {
	const node = new Arca();
	const { context, requests } = createExecuteContext({ items: [] });
	assert.deepEqual(await node.execute.call(context), [[]]);
	assert.equal(requests.length, 0);
});

test("execute rejects unknown resources and operations for every resource", async (t) => {
	const node = new Arca();

	const unknownResource = createExecuteContext({
		params: [{ resource: "unknownResource", operation: "anything" }],
		continueOnFail: true,
	});
	assert.deepEqual(await node.execute.call(unknownResource.context), [
		[
			{
				json: { error: "Unknown resource: unknownResource" },
				pairedItem: { item: 0 },
			},
		],
	]);
	assert.equal(unknownResource.requests.length, 0);

	await t.test("unknown operation in each resource", async () => {
		for (const resource of [
			"user",
			"workspace",
			"folder",
			"list",
			"task",
			"status",
			"label",
			"comment",
		]) {
			const { context, requests } = createExecuteContext({
				params: [{ resource, operation: "notAnOperation" }],
				continueOnFail: true,
			});
			const output = await node.execute.call(context);
			assert.deepEqual(output, [
				[
					{
						json: { error: `Unknown ${resource} operation: notAnOperation` },
						pairedItem: { item: 0 },
					},
				],
			]);
			assert.equal(requests.length, 0);
		}
	});
});

test("execute maps HTTP errors to error items when continueOnFail is enabled", async () => {
	const node = new Arca();
	const { context } = createExecuteContext({
		items: [{ json: {} }, { json: {} }],
		params: [
			{ resource: "workspace", operation: "listWorkspaces" },
			{ resource: "user", operation: "getCurrentUser" },
		],
		error: new Error("Request failed"),
		continueOnFail: true,
	});

	const output = await node.execute.call(context);

	assert.deepEqual(output, [
		[
			{ json: { error: "Request failed" }, pairedItem: { item: 0 } },
			{ json: { error: "Request failed" }, pairedItem: { item: 1 } },
		],
	]);
});

test("execute throws NodeApiError when continueOnFail is disabled", async () => {
	const node = new Arca();
	const { context } = createExecuteContext({
		params: [{ resource: "user", operation: "getCurrentUser" }],
		error: new Error("Request failed"),
		continueOnFail: false,
	});

	await assert.rejects(
		() => node.execute.call(context),
		(error) => error instanceof NodeApiError,
	);
});
