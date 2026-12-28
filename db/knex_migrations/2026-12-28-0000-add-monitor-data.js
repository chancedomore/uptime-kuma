exports.up = function (knex) {
    return knex.schema.createTable("monitor_data", (table) => {
        table.increments("id");
        table
            .integer("monitor_id")
            .unsigned()
            .notNullable()
            .unique()
            .references("id")
            .inTable("monitor")
            .onDelete("CASCADE")
            .onUpdate("CASCADE");
        table.text("data_json").notNullable();
        table.datetime("updated_at").notNullable();
    });
};

exports.down = function (knex) {
    return knex.schema.dropTable("monitor_data");
};
