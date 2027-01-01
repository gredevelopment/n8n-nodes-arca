import assert from "node:assert/strict";
import test from "node:test";
import { loadDist } from "./helpers.mjs";

const { ArcaTrigger } = loadDist("nodes/ArcaTrigger/ArcaTrigger.node.js");
const FIXED_DATE = new Date("2027-01-01T00:00:00.000Z");
const FIXED_TIMESTAMP = FIXED_DATE.toISOString();

function createWebhookContext({ body = {}, headers = {}, authToken = "" } = {}) {
	return {
		getBodyData() {
			return body;
		},
		getHeaderData() {
			return headers;
		},
		getNodeParameter(name, fallback) {
			if (name === "authToken") return authToken;
			return fallback;
		},
		helpers: {
			returnJsonArray(items) {
				return items.map((json) => ({ json }));
			},
		},
	};
}

test("ArcaTrigger description declares a POST webhook trigger with optional credentials", () => {
	const trigger = new ArcaTrigger();
	const description = trigger.description;

	assert.equal(description.name, "arcaTrigger");
	assert.equal(description.displayName, "Arca Trigger");
	assert.deepEqual(description.group, ["trigger"]);
	assert.deepEqual(description.inputs, []);
	assert.deepEqual(description.outputs, ["main"]);
	assert.deepEqual(description.webhooks, [
		{
			name: "default",
			httpMethod: "POST",
			responseMode: "onReceived",
			path: "arca-webhook",
		},
	]);
	assert.equal(description.credentials[0].name, "arcaApi");
	assert.equal(description.credentials[0].required, false);

	const authTokenField = description.properties.find((property) => property.name === "authToken");
	assert.ok(authTokenField);
	assert.equal(authTokenField.typeOptions.password, true);
	assert.equal(authTokenField.default, "");
});

test("webhook rejects missing or invalid Arca user agent", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: FIXED_DATE });
	const trigger = new ArcaTrigger();

	for (const headers of [{}, { "user-agent": "curl/8.0" }, { "user-agent": "" }]) {
		const result = await trigger.webhook.call(createWebhookContext({ headers }));
		assert.equal(result.webhookResponse.status, 401);
		assert.deepEqual(result.webhookResponse.body, { error: "Unauthorized: Invalid user agent" });
		assert.deepEqual(result.workflowData[0][0].json, {
			source: "Arca",
			node: "ArcaTrigger",
			error: "Unauthorized: Invalid user agent",
			timestamp: FIXED_TIMESTAMP,
		});
	}
	t.mock.timers.reset();
});

test("webhook enforces configured bearer auth token", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: FIXED_DATE });
	const trigger = new ArcaTrigger();
	const baseHeaders = { "user-agent": "Arca-Webhooks/1.0", "x-arca-event": "ping" };

	for (const headers of [
		baseHeaders,
		{ ...baseHeaders, authorization: "Bearer wrong-token" },
		{ ...baseHeaders, authorization: "secret-token" },
	]) {
		const result = await trigger.webhook.call(
			createWebhookContext({ headers, authToken: "secret-token" }),
		);
		assert.equal(result.webhookResponse.status, 401);
		assert.deepEqual(result.webhookResponse.body, {
			error: "Unauthorized: Invalid or missing auth token",
		});
		assert.equal(result.workflowData[0][0].json.error, "Unauthorized: Invalid or missing auth token");
		assert.equal(result.workflowData[0][0].json.timestamp, FIXED_TIMESTAMP);
	}

	const accepted = await trigger.webhook.call(
		createWebhookContext({
			headers: { ...baseHeaders, authorization: "Bearer secret-token" },
			authToken: "secret-token",
		}),
	);
	assert.equal(accepted.webhookResponse.status, 200);
	assert.equal(accepted.workflowData[0][0].json.event, "ping");
	t.mock.timers.reset();
});

test("webhook responds to ping events without requiring an event payload", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: FIXED_DATE });
	const trigger = new ArcaTrigger();

	const result = await trigger.webhook.call(
		createWebhookContext({
			headers: { "user-agent": "Arca-Webhooks/1.0", "x-arca-event": "ping" },
			body: { detail: "ok" },
		}),
	);

	assert.equal(result.webhookResponse.status, 200);
	assert.deepEqual(result.webhookResponse.body, { message: "Webhook ping received successfully" });
	assert.deepEqual(result.workflowData, [
		[
			{
				json: {
					source: "Arca",
					node: "ArcaTrigger",
					event: "ping",
					message: "Webhook setup successful",
					timestamp: FIXED_TIMESTAMP,
					detail: "ok",
				},
			},
		],
	]);
	t.mock.timers.reset();
});

test("webhook rejects missing or unsupported event types", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: FIXED_DATE });
	const trigger = new ArcaTrigger();
	const headers = { "user-agent": "Arca-Webhooks/1.0" };

	for (const body of [{}, { event: "user.created" }, { event: "task" }, { event: "Task.created" }]) {
		const result = await trigger.webhook.call(createWebhookContext({ headers, body }));
		assert.equal(result.webhookResponse.status, 400);
		assert.deepEqual(result.webhookResponse.body, { error: "Invalid or missing event type" });
		const data = result.workflowData[0][0].json;
		assert.equal(data.error, "Invalid or missing event type");
		assert.equal(data.receivedEvent, body.event);
		assert.equal(data.timestamp, FIXED_TIMESTAMP);
	}
	t.mock.timers.reset();
});

test("webhook emits accepted task, folder, and list events with expected payload", async (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: FIXED_DATE });
	const trigger = new ArcaTrigger();

	for (const [headerEvent, bodyEvent, expectedEvent] of [
		["task.created", "ignored", "task.created"],
		["folder.updated", undefined, "folder.updated"],
		[undefined, "list.deleted", "list.deleted"],
	]) {
		const body = {
			...(bodyEvent ? { event: bodyEvent } : {}),
			timestamp: "2026-12-31T23:59:59.000Z",
			workspace: { id: 11 },
			user: { id: 7 },
			before: { title: "Before" },
			after: { title: "After" },
		};
		const headers = {
			"user-agent": "Arca-Webhooks/1.0",
			...(headerEvent ? { "x-arca-event": headerEvent } : {}),
		};

		const result = await trigger.webhook.call(createWebhookContext({ body, headers }));

		assert.equal(result.webhookResponse.status, 200);
		assert.deepEqual(result.webhookResponse.body, {
			message: "Arca webhook received successfully",
			event: expectedEvent,
			processed: true,
		});
		assert.deepEqual(result.workflowData, [
			[
				{
					json: {
						source: "Arca",
						node: "ArcaTrigger",
						event: expectedEvent,
						timestamp: "2026-12-31T23:59:59.000Z",
						workspace: { id: 11 },
						user: { id: 7 },
						before: { title: "Before" },
						after: { title: "After" },
					},
				},
			],
		]);
	}

	const withoutTimestamp = await trigger.webhook.call(
		createWebhookContext({
			headers: { "user-agent": "Arca-Webhooks/1.0", "x-arca-event": "task.updated" },
			body: { after: { id: 41 } },
		}),
	);
	assert.equal(withoutTimestamp.workflowData[0][0].json.timestamp, FIXED_TIMESTAMP);
	t.mock.timers.reset();
});

test("webhook lifecycle methods are manual no-ops", async () => {
	const trigger = new ArcaTrigger();
	const methods = trigger.webhookMethods.default;
	assert.equal(await methods.checkExists.call({}), false);
	assert.equal(await methods.create.call({}), true);
	assert.equal(await methods.delete.call({}), true);
});
