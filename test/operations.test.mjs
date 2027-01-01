import assert from "node:assert/strict";
import test from "node:test";
import { createOperationContext, loadDist } from "./helpers.mjs";

const { baseUrl } = loadDist("nodes/Arca/baseUrl.js");
const operations = loadDist("nodes/Arca/operations/index.js");

const responseBody = { id: 900, name: "Example" };

const requestCases = [
	["getCurrentUser", {}, "GET", "/me"],
	["listWorkspaces", {}, "GET", "/workspaces"],
	["getWorkspace", { workspaceId: 11 }, "GET", "/workspaces/11"],
	["listWorkspaceMembers", { workspaceId: 11 }, "GET", "/workspaces/11/members"],
	["listFolders", { workspaceId: 11 }, "GET", "/workspaces/11/folders"],
	[
		"createFolder",
		{ workspaceId: 11, name: "Roadmap" },
		"POST",
		"/folders",
		{ workspace_id: 11, name: "Roadmap" },
	],
	[
		"updateFolder",
		{ folderIdToModify: 21, additionalFields: { name: "Renamed" } },
		"PATCH",
		"/folders/21",
		{ name: "Renamed" },
	],
	["deleteFolder", { folderIdToModify: 21 }, "DELETE", "/folders/21"],
	["listLists", { workspaceId: 11 }, "GET", "/workspaces/11/lists"],
	[
		"createList",
		{ workspaceId: 11, name: "Sprint" },
		"POST",
		"/lists",
		{ workspace_id: 11, name: "Sprint" },
	],
	[
		"updateList",
		{ listIdToModify: 31, additionalFields: { name: "Renamed" } },
		"PATCH",
		"/lists/31",
		{ name: "Renamed" },
	],
	["deleteList", { listIdToModify: 31 }, "DELETE", "/lists/31"],
	[
		"listTasks",
		{ workspaceId: 11 },
		"GET",
		"/workspaces/11/tasks",
		undefined,
		{ page: 1, limit: 50 },
	],
	["getTask", { taskId: 41 }, "GET", "/tasks/41"],
	[
		"createTask",
		{ listId: 31, title: "Write tests" },
		"POST",
		"/tasks",
		{ list_id: 31, title: "Write tests" },
	],
	[
		"updateTask",
		{ taskId: 41, additionalFields: { title: "Updated" } },
		"PATCH",
		"/tasks/41",
		{ title: "Updated" },
	],
	["deleteTask", { taskId: 41 }, "DELETE", "/tasks/41"],
	["listStatuses", { workspaceId: 11 }, "GET", "/workspaces/11/statuses"],
	[
		"createStatus",
		{ workspaceId: 11, name: "Done", category: "completed" },
		"POST",
		"/statuses",
		{ workspace_id: 11, name: "Done", category: "completed" },
	],
	[
		"updateStatus",
		{ statusId: 51, additionalFields: { name: "Renamed" } },
		"PATCH",
		"/statuses/51",
		{ name: "Renamed" },
	],
	["deleteStatus", { statusId: 51, additionalFields: {} }, "DELETE", "/statuses/51", undefined, {}],
	["listLabels", { workspaceId: 11 }, "GET", "/workspaces/11/labels"],
	[
		"createLabel",
		{ workspaceId: 11, name: "Bug" },
		"POST",
		"/labels",
		{ workspace_id: 11, name: "Bug" },
	],
	[
		"updateLabel",
		{ labelId: 61, additionalFields: { name: "Renamed" } },
		"PATCH",
		"/labels/61",
		{ name: "Renamed" },
	],
	["deleteLabel", { labelId: 61 }, "DELETE", "/labels/61"],
	["listComments", { taskId: 41 }, "GET", "/tasks/41/comments"],
	[
		"createComment",
		{ taskId: 41, content: "<p>Looks good</p>" },
		"POST",
		"/tasks/41/comments",
		{ content: "<p>Looks good</p>" },
	],
];

test("all operations construct authenticated requests against the API base URL", async (t) => {
	for (const [name, params, method, path, expectedBody, expectedQs] of requestCases) {
		await t.test(name, async () => {
			const { context, requests } = createOperationContext(params, responseBody);
			const result = await operations[name].call(context, 2);

			assert.deepEqual(result, {
				json: responseBody,
				pairedItem: { item: 2 },
			});
			assert.equal(requests.length, 1);
			assert.equal(requests[0].credentialName, "arcaApi");

			const options = requests[0].options;
			assert.equal(options.method, method);
			assert.equal(options.url, `${baseUrl}${path}`);
			assert.equal(options.json, true);
			assert.equal(options.url.includes("//", 8), false);

			if (expectedBody === undefined) {
				assert.equal(options.body, undefined);
			} else {
				assert.deepEqual(options.body, expectedBody);
			}
			if (expectedQs === undefined) {
				assert.equal(options.qs, undefined);
			} else {
				assert.deepEqual(options.qs, expectedQs);
			}
		});
	}
});

test("create operations include optional fields when provided", async () => {
	const cases = [
		{
			name: "createFolder",
			params: { workspaceId: 11, name: "Roadmap", additionalFields: { icon: "folder", color: "blue" } },
			method: "POST",
			url: `${baseUrl}/folders`,
			body: { workspace_id: 11, name: "Roadmap", icon: "folder", color: "blue" },
		},
		{
			name: "createList",
			params: {
				workspaceId: 11,
				name: "Sprint",
				additionalFields: { folderId: 21, icon: "list", color: "green" },
			},
			method: "POST",
			url: `${baseUrl}/lists`,
			body: { workspace_id: 11, name: "Sprint", folder_id: 21, icon: "list", color: "green" },
		},
		{
			name: "createTask",
			params: {
				listId: 31,
				title: "Ship release",
				additionalFields: {
					description: "<p>Details</p>",
					priority: "high",
					statusIdForTask: 51,
					dueDate: "2027-02-01T00:00:00.000Z",
					startDate: "2027-01-15T00:00:00.000Z",
				},
			},
			method: "POST",
			url: `${baseUrl}/tasks`,
			body: {
				list_id: 31,
				title: "Ship release",
				description: "<p>Details</p>",
				priority: "high",
				status_id: 51,
				due_date: "2027-02-01T00:00:00.000Z",
				start_date: "2027-01-15T00:00:00.000Z",
			},
		},
		{
			name: "createStatus",
			params: {
				workspaceId: 11,
				name: "Ready",
				category: "pending",
				additionalFields: { icon: "circle", color: "orange" },
			},
			method: "POST",
			url: `${baseUrl}/statuses`,
			body: { workspace_id: 11, name: "Ready", category: "pending", icon: "circle", color: "orange" },
		},
		{
			name: "createLabel",
			params: { workspaceId: 11, name: "Urgent", additionalFields: { color: "red" } },
			method: "POST",
			url: `${baseUrl}/labels`,
			body: { workspace_id: 11, name: "Urgent", color: "red" },
		},
	];

	for (const item of cases) {
		const { context, requests } = createOperationContext(item.params, responseBody);
		await operations[item.name].call(context, 0);
		assert.equal(requests[0].options.method, item.method);
		assert.equal(requests[0].options.url, item.url);
		assert.deepEqual(requests[0].options.body, item.body);
	}
});

test("create operations omit empty optional fields", async () => {
	const folder = createOperationContext(
		{ workspaceId: 11, name: "Roadmap", additionalFields: { icon: "", color: "" } },
		responseBody,
	);
	await operations.createFolder.call(folder.context, 0);
	assert.deepEqual(folder.requests[0].options.body, { workspace_id: 11, name: "Roadmap" });

	const list = createOperationContext(
		{ workspaceId: 11, name: "Sprint", additionalFields: { folderId: 0, icon: "", color: "" } },
		responseBody,
	);
	await operations.createList.call(list.context, 0);
	assert.deepEqual(list.requests[0].options.body, { workspace_id: 11, name: "Sprint" });

	const task = createOperationContext(
		{
			listId: 31,
			title: "Task",
			additionalFields: {
				description: "",
				priority: "",
				statusIdForTask: 0,
				dueDate: "",
				startDate: "",
			},
		},
		responseBody,
	);
	await operations.createTask.call(task.context, 0);
	assert.deepEqual(task.requests[0].options.body, { list_id: 31, title: "Task" });
});

test("update operations send only provided fields and map API field names", async () => {
	const folder = createOperationContext(
		{ folderIdToModify: 21, additionalFields: { name: "Renamed", icon: "folder", color: "purple" } },
		responseBody,
	);
	await operations.updateFolder.call(folder.context, 0);
	assert.deepEqual(folder.requests[0].options.body, { name: "Renamed", icon: "folder", color: "purple" });

	const list = createOperationContext(
		{
			listIdToModify: 31,
			additionalFields: { name: "Renamed", folderId: 22, icon: "list", color: "teal" },
		},
		responseBody,
	);
	await operations.updateList.call(list.context, 0);
	assert.deepEqual(list.requests[0].options.body, {
		name: "Renamed",
		icon: "list",
		color: "teal",
		folder_id: 22,
	});

	const task = createOperationContext(
		{
			taskId: 41,
			additionalFields: {
				title: "Updated",
				description: "<p>New</p>",
				priority: "low",
				statusIdForTask: 52,
				listId: 32,
				dueDate: "2027-03-01",
				startDate: "2027-02-01",
			},
		},
		responseBody,
	);
	await operations.updateTask.call(task.context, 0);
	assert.deepEqual(task.requests[0].options.body, {
		title: "Updated",
		description: "<p>New</p>",
		priority: "low",
		status_id: 52,
		list_id: 32,
		due_date: "2027-03-01",
		start_date: "2027-02-01",
	});

	const status = createOperationContext(
		{
			statusId: 51,
			additionalFields: {
				name: "Finished",
				category: "completed",
				icon: "check",
				color: "green",
				position: 0,
			},
		},
		responseBody,
	);
	await operations.updateStatus.call(status.context, 0);
	assert.deepEqual(status.requests[0].options.body, {
		name: "Finished",
		category: "completed",
		icon: "check",
		color: "green",
		position: 0,
	});

	const label = createOperationContext(
		{ labelId: 61, additionalFields: { name: "Critical", color: "red" } },
		responseBody,
	);
	await operations.updateLabel.call(label.context, 0);
	assert.deepEqual(label.requests[0].options.body, { name: "Critical", color: "red" });

	const emptyLabel = createOperationContext(
		{ labelId: 61, additionalFields: { name: "", color: "" } },
		responseBody,
	);
	await operations.updateLabel.call(emptyLabel.context, 0);
	assert.deepEqual(emptyLabel.requests[0].options.body, {});
});

test("listTasks builds pagination and optional list filter query params", async () => {
	const defaults = createOperationContext({ workspaceId: 11 }, []);
	await operations.listTasks.call(defaults.context, 0);
	assert.deepEqual(defaults.requests[0].options.qs, { page: 1, limit: 50 });

	const filtered = createOperationContext(
		{ workspaceId: 11, additionalFields: { page: 3, limit: 20, listId: 31 } },
		[],
	);
	await operations.listTasks.call(filtered.context, 0);
	assert.deepEqual(filtered.requests[0].options.qs, { page: 3, limit: 20, list_id: 31 });

	const zeroFallback = createOperationContext(
		{ workspaceId: 11, additionalFields: { page: 0, limit: 0, listId: 0 } },
		[],
	);
	await operations.listTasks.call(zeroFallback.context, 0);
	assert.deepEqual(zeroFallback.requests[0].options.qs, { page: 1, limit: 50 });
});

test("deleteStatus maps reassignment to query string and always sends qs", async () => {
	const withReassign = createOperationContext(
		{ statusId: 51, additionalFields: { reassignTo: 52 } },
		responseBody,
	);
	await operations.deleteStatus.call(withReassign.context, 0);
	assert.equal(withReassign.requests[0].options.method, "DELETE");
	assert.equal(withReassign.requests[0].options.url, `${baseUrl}/statuses/51`);
	assert.deepEqual(withReassign.requests[0].options.qs, { reassign_to: 52 });

	const withoutReassign = createOperationContext({ statusId: 51, additionalFields: {} }, responseBody);
	await operations.deleteStatus.call(withoutReassign.context, 0);
	assert.deepEqual(withoutReassign.requests[0].options.qs, {});
});

test("delete operations normalise empty responses to a success object and pass through payloads", async () => {
	for (const name of ["deleteFolder", "deleteList", "deleteTask", "deleteStatus", "deleteLabel"]) {
		const params =
			name === "deleteFolder"
				? { folderIdToModify: 21 }
				: name === "deleteList"
					? { listIdToModify: 31 }
					: name === "deleteTask"
						? { taskId: 41 }
						: name === "deleteStatus"
							? { statusId: 51, additionalFields: {} }
							: { labelId: 61 };

		for (const emptyValue of ["", undefined]) {
			const { context } = createOperationContext(params, emptyValue);
			const result = await operations[name].call(context, 1);
			assert.deepEqual(result, { json: { success: true }, pairedItem: { item: 1 } }, name);
		}

		const { context } = createOperationContext(params, responseBody);
		const result = await operations[name].call(context, 0);
		assert.deepEqual(result, { json: responseBody, pairedItem: { item: 0 } }, name);
	}
});

test("operation errors propagate to the caller", async () => {
	const failure = new Error("Request failed");
	const { context } = createOperationContext({ workspaceId: 11 }, failure);
	await assert.rejects(() => operations.getWorkspace.call(context, 0), /Request failed/);
});
