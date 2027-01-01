import assert from "node:assert/strict";
import test from "node:test";
import { loadDist } from "./helpers.mjs";

const resources = loadDist("nodes/Arca/resources/index.js");
const operations = loadDist("nodes/Arca/operations/index.js");
const colorOptions = loadDist("nodes/Arca/resources/colors.js").colorOptions;
const { Arca } = loadDist("nodes/Arca/Arca.node.js");

const resourceModules = {
	user: { operations: resources.userOperations, fields: resources.userFields },
	workspace: { operations: resources.workspacesOperations, fields: resources.workspacesFields },
	folder: { operations: resources.foldersOperations, fields: resources.foldersFields },
	list: { operations: resources.listsOperations, fields: resources.listsFields },
	task: { operations: resources.tasksOperations, fields: resources.tasksFields },
	status: { operations: resources.statusesOperations, fields: resources.statusesFields },
	label: { operations: resources.labelsOperations, fields: resources.labelsFields },
	comment: { operations: resources.commentsOperations, fields: resources.commentsFields },
};

function operationSelector(module) {
	const selector = module.operations.find((property) => property.name === "operation");
	assert.ok(selector, "resource module must define an operation selector");
	return selector;
}

test("Arca node description exposes each resource, operation, field, and credential", () => {
	const node = new Arca();
	const description = node.description;

	assert.equal(description.name, "arca");
	assert.equal(description.displayName, "Arca");
	assert.equal(description.credentials.length, 1);
	assert.deepEqual(description.credentials[0], {
		displayName: "Arca API Key",
		name: "arcaApi",
		required: true,
	});

	const resourceSelector = description.properties.find((property) => property.name === "resource");
	assert.ok(resourceSelector);
	assert.equal(resourceSelector.type, "options");
	assert.equal(resourceSelector.noDataExpression, true);
	assert.equal(resourceSelector.default, "user");
	assert.deepEqual(
		resourceSelector.options.map((option) => option.value).sort(),
		Object.keys(resourceModules).sort(),
	);
	for (const option of resourceSelector.options) {
		assert.equal(typeof option.name, "string");
		assert.ok(option.name.length > 0);
	}

	for (const [resource, module] of Object.entries(resourceModules)) {
		const selector = operationSelector(module);
		assert.deepEqual(selector.displayOptions.show.resource, [resource]);
		assert.ok(description.properties.includes(selector), `description missing ${resource} operations`);
		for (const field of module.fields) {
			assert.ok(description.properties.includes(field), `description missing field ${field.name}`);
		}
	}

	assert.deepEqual(Object.keys(node.methods.loadOptions).sort(), [
		"getFolders",
		"getLabels",
		"getLists",
		"getStatuses",
		"getWorkspaces",
	]);
});

test("operation selectors are valid and match exported operation handlers", () => {
	const declaredOperations = new Set();

	for (const [resource, module] of Object.entries(resourceModules)) {
		const selector = operationSelector(module);
		assert.equal(selector.type, "options");
		assert.equal(selector.noDataExpression, true);
		assert.ok(selector.options.length > 0, `${resource} must offer operations`);

		const values = selector.options.map((option) => option.value);
		assert.equal(new Set(values).size, values.length, `${resource} has duplicate operation values`);
		assert.ok(values.includes(selector.default), `${resource} default must be a listed operation`);

		for (const option of selector.options) {
			for (const key of ["name", "value", "action", "description"]) {
				assert.equal(typeof option[key], "string", `${resource}.${option.value}.${key} must be a string`);
				assert.ok(option[key].trim().length > 0, `${resource}.${option.value}.${key} must not be empty`);
			}
			assert.equal(typeof operations[option.value], "function", `missing handler for ${option.value}`);
			declaredOperations.add(option.value);
		}
	}

	const exportedHandlers = Object.entries(operations)
		.filter(([, value]) => typeof value === "function")
		.map(([name]) => name)
		.sort();
	assert.deepEqual(exportedHandlers, [...declaredOperations].sort());
});

test("fields reference valid resources and operations", () => {
	const operationValuesByResource = Object.fromEntries(
		Object.entries(resourceModules).map(([resource, module]) => [
			resource,
			new Set(operationSelector(module).options.map((option) => option.value)),
		]),
	);

	for (const [resource, module] of Object.entries(resourceModules)) {
		for (const field of module.fields) {
			assert.equal(typeof field.displayName, "string", `${resource}.${field.name} needs displayName`);
			assert.ok(field.displayName.trim().length > 0);
			assert.equal(typeof field.name, "string");
			assert.ok(field.name.trim().length > 0);
			assert.equal(typeof field.type, "string");

			const show = field.displayOptions?.show;
			assert.ok(show, `${resource}.${field.name} must declare displayOptions.show`);
			assert.ok(Array.isArray(show.resource) && show.resource.length > 0);
			for (const shownResource of show.resource) {
				assert.ok(
					Object.hasOwn(resourceModules, shownResource),
					`${resource}.${field.name} references unknown resource ${shownResource}`,
				);
			}
			if (show.operation !== undefined) {
				assert.ok(Array.isArray(show.operation) && show.operation.length > 0);
				for (const shownOperation of show.operation) {
					assert.ok(
						operationValuesByResource[resource].has(shownOperation),
						`${resource}.${field.name} references unknown operation ${shownOperation}`,
					);
				}
			}
		}
	}
});

test("static option lists and additional field collections are well formed", () => {
	assert.ok(Array.isArray(colorOptions) && colorOptions.length > 0);
	assert.equal(
		new Set(colorOptions.map((option) => option.value)).size,
		colorOptions.length,
		"color values must be unique",
	);
	for (const option of colorOptions) {
		assert.ok(option.name.trim().length > 0);
		assert.ok(option.value.trim().length > 0);
	}

	for (const [resource, module] of Object.entries(resourceModules)) {
		for (const field of module.fields) {
			if (field.type === "options" && Array.isArray(field.options)) {
				const values = field.options.map((option) => option.value);
				assert.equal(new Set(values).size, values.length, `${resource}.${field.name} duplicate options`);
				for (const option of field.options) {
					assert.ok(String(option.name).trim().length > 0);
					assert.ok(String(option.value).trim().length > 0);
				}
				if (field.default !== undefined && field.default !== "") {
					assert.ok(values.includes(field.default), `${resource}.${field.name} default not in options`);
				}
			}

			if (field.name === "additionalFields") {
				assert.equal(field.type, "collection");
				assert.ok(Array.isArray(field.options) && field.options.length > 0);
				const names = field.options.map((option) => option.name);
				assert.equal(new Set(names).size, names.length, `${resource} duplicate additional field names`);
				for (const option of field.options) {
					assert.ok(option.displayName.trim().length > 0);
					assert.ok(option.name.trim().length > 0);
					assert.ok(option.type.trim().length > 0);
					assert.ok(Object.hasOwn(option, "default"), `${resource}.${option.name} missing default`);
				}
			}
		}
	}
});
