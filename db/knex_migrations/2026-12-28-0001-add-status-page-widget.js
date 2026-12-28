exports.up = function (knex) {
    return knex.schema.createTable("status_page_widget", (table) => {
        table.increments("id");
        table
            .integer("status_page_id")
            .unsigned()
            .notNullable()
            .references("id")
            .inTable("status_page")
            .onDelete("CASCADE")
            .onUpdate("CASCADE");
        table
            .integer("monitor_id")
            .unsigned()
            .notNullable()
            .references("id")
            .inTable("monitor")
            .onDelete("CASCADE")
            .onUpdate("CASCADE");
        table.string("key", 64).notNullable();
        table.string("label", 100).notNullable();
        table.string("kind", 16).notNullable().defaultTo("text");
        table.string("max_key", 64).nullable();
        table.string("icon", 64).nullable();
        table.string("color", 32).nullable();
        table.integer("sort_order").notNullable().defaultTo(1000);

        table.unique(["status_page_id", "monitor_id", "key"], "status_page_widget_unique");
    });
};

exports.down = function (knex) {
    return knex.schema.dropTable("status_page_widget");
};
