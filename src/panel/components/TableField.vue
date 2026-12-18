<template>
  <k-field v-bind="$props" class="k-table-field">
    <template v-if="!disabled" #options>
      <k-button-group layout="collapsed">
        <k-button
          :disabled="columns.length >= maxColumns"
          :text="$t('field.table.column')"
          icon="add"
          variant="filled"
          size="xs"
          @click="add('column')"
        />
        <k-button
          icon="dots"
          size="xs"
          variant="filled"
          @click="$refs.options.toggle()"
        />
        <k-dropdown-content
          ref="options"
          :options="tableOptions"
          align-x="end"
        />
      </k-button-group>
    </template>

    <div :aria-disabled="disabled" class="k-table">
      <table :data-disabled="disabled" :data-indexed="hasIndexColumn">
        <!-- Header Row -->
        <thead>
          <k-draggable
            :options="dragOptions"
            :handle="true"
            element="tr"
            @end="onDrag($event, 'column')"
          >
            <th
              v-if="hasIndexColumn"
              data-mobile="true"
              class="k-table-index-column"
            >
              #
            </th>

            <!-- Header Column -->
            <th
              v-for="(column, columnIndex) in columns"
              :key="columnIndex + '-header'"
              :data-align="hasAlignment"
              data-mobile="true"
              class="k-table-column k-table-header" :class="[{ 'k-table-sortable-row': isSortable }]"
            >
              <k-bar>
                <k-sort-handle v-if="isSortable" class="k-table-sort-handle" />

                <k-text-input
                  v-if="hasHeaders"
                  v-model="columns[columnIndex]"
                  :disabled="disabled"
                  :spellcheck="false"
                  :placeholder="`${$t('field.table.column')} ${columnIndex + 1}`"
                  @input="update()"
                />
                <k-text v-else>
                  {{ $t('field.table.column') }} {{ columnIndex + 1 }}
                </k-text>

                <k-options-dropdown
                  v-if="!disabled"
                  :options="columnOptions"
                  @option="columnOption($event, columnIndex)"
                />
              </k-bar>
            </th>

            <th
              v-if="hasOptions"
              data-mobile="true"
              class="k-table-options-column"
            />
          </k-draggable>
        </thead>

        <!-- Rows -->
        <k-draggable
          :options="dragOptions"
          :handle="true"
          element="tbody"
          @end="onDrag($event, 'row')"
        >
          <!-- Empty -->
          <tr v-if="rows.length === 0">
            <td :colspan="colspan" class="k-table-empty">
              {{ empty ?? $t('field.table.empty.rows') }}
            </td>
          </tr>

          <template v-else>
            <tr
              v-for="(row, rowIndex) in rows"
              :key="'row-' + rowIndex"
              :class="[{ 'k-table-sortable-row': isSortable && rows.length > 1 }]"
              :data-sortable="isSortable && rows.length > 1"
            >
              <!-- Index & drag handle -->
              <td
                v-if="hasIndexColumn"
                data-mobile="true"
                class="k-table-index-column"
              >
                <div class="k-table-index" v-text="index + rowIndex" />

                <k-sort-handle
                  v-if="isSortable && rows.length > 1"
                  class="k-table-sort-handle"
                />
              </td>

              <!-- Column -->
              <td
                v-for="(column, columnIndex) in row"
                :key="rowIndex + '-' + columnIndex"
                :data-align="hasAlignment"
                data-mobile="true"
                class="k-table-column k-table-cell"
              >
                <k-writer-input
                  v-model="row[columnIndex]"
                  :disabled="disabled"
                  :inline="true"
                  :nodes="false"
                  :marks="marks"
                  :spellcheck="false"
                  @input="update()"
                />
              </td>

              <!-- Options -->
              <td
                v-if="hasOptions"
                data-mobile="true"
                class="k-table-options-column"
              >
                <k-options-dropdown
                  :options="rowOptions"
                  @option="rowOption($event, rowIndex)"
                />
              </td>
            </tr>
          </template>
        </k-draggable>
      </table>
    </div>

    <!-- Footer -->
    <footer v-if="!disabled">
      <k-button
        :text="$t('field.table.row')"
        icon="add"
        size="xs"
        variant="filled"
        @click="add('row')"
      />
    </footer>
  </k-field>
</template>

<script>
export default {
  extends: "k-field",
  props: {
    align: String,
    duplicate: {
      type: Boolean,
      default: true,
    },
    empty: String,
    headers: {
      type: Boolean,
      default: true,
    },
    index: {
      type: [Number, Boolean],
      default: 1,
    },
    minColumns: {
      type: Number,
      default: 2,
    },
    maxColumns: {
      type: Number,
      default: 8,
    },
    marks: {
      type: [Boolean, Array],
      default: true,
    },
    sortable: {
      type: Boolean,
      default: true,
    },
    value: [String, Array],
  },
  data() {
    return {
      emptyColumnCount: this.minColumns,
    };
  },
  computed: {
    columns() {
      const firstRow = this.table[0];

      if (this.hasHeaders) {
        return firstRow ?? Array.from({ length: this.minColumns }).fill("");
      }

      return Array.from({
        length: firstRow?.length || this.emptyColumnCount,
      }).fill("");
    },
    rows() {
      return this.hasHeaders
        ? this.table.slice(1)
        : this.table;
    },
    colspan() {
      let span = this.columns.length;

      if (this.hasIndexColumn) {
        span++;
      }

      return span;
    },
    hasHeaders() {
      return this.headers;
    },
    hasAlignment() {
      return this.align;
    },
    hasOptions() {
      return !this.disabled && this.rows.length !== 0;
    },
    hasIndexColumn() {
      return this.isSortable || this.index !== false;
    },
    isSortable() {
      return !this.disabled && this.index !== false && this.sortable;
    },
    table() {
      const clearValue = value => value.trim().replace(/^[>\\|-]?[\s"']*(.*?)["']?$/, "$1") || "";
      const isRowBreak = value => /^\s*-\s*$/.test(value);
      const isMultiline = value => /^\s*-\s*[>|]\s*$/.test(value);

      const parseRows = (value) => {
        const rows = [];
        let currentRow = [];
        let currentCell = "";
        let inMultilineCell = false;

        value.split("\n").forEach((line) => {
          if (isRowBreak(line)) {
            if (inMultilineCell) {
              currentRow.push(clearValue(currentCell));
              currentCell = "";
              inMultilineCell = false;
            }
            if (currentRow.length > 0) {
              rows.push(currentRow);
              currentRow = [];
            }
          } else if (isMultiline(line)) {
            if (inMultilineCell) {
              currentRow.push(clearValue(currentCell));
              currentCell = "";
            }
            inMultilineCell = true;
          } else if (inMultilineCell) {
            if (line.trim().startsWith("-") && !line.trim().startsWith("- >")) {
              inMultilineCell = false;
              currentRow.push(clearValue(currentCell));
              currentCell = "";
              if (!isRowBreak(line)) {
                currentRow.push(clearValue(line));
              }
            } else {
              currentCell += (currentCell ? "\n" : "") + line.trim();
            }
          } else {
            currentRow.push(clearValue(line));
          }
        });

        if (inMultilineCell && currentCell.trim()) {
          currentRow.push(clearValue(currentCell));
        }

        if (currentRow.length > 0)
          rows.push(currentRow);

        return rows;
      };

      let rows = typeof this.value === "string"
        ? parseRows(this.value)
        : this.value;

      if (!Array.isArray(rows) || rows.length === 0) {
        rows = this.hasHeaders
          ? [
              Array.from({ length: this.minColumns }).fill(""),
            ]
          : [];
      }

      rows.forEach((row) => {
        while (row.length < this.minColumns) row.push("");
      });

      return rows;
    },
    dragOptions() {
      return {
        disabled: !this.sortable,
        draggable: ".k-table-sortable-row",
        fallbackClass: "k-table-row-fallback",
        ghostClass: "k-table-row-ghost",
      };
    },
    tableOptions() {
      return [
        {
          click: () => this.remove("all"),
          disabled: this.rows.length === 0 && this.columns.length <= this.minColumns,
          icon: "trash",
          text: this.$t("delete.all"),
        },
      ];
    },
    columnOptions() {
      return [
        {
          disabled: this.columns.length >= this.maxColumns,
          icon: "angle-left",
          text: this.$t("insert.before"),
          click: "insertBefore",
        },
        {
          disabled: this.columns.length >= this.maxColumns,
          icon: "angle-right",
          text: this.$t("insert.after"),
          click: "insertAfter",
        },
        "-",
        {
          icon: "eraser",
          text: this.$t("field.table.clear"),
          click: "clear",
        },
        {
          disabled: !this.duplicate || this.columns.length >= this.maxColumns,
          icon: "copy",
          text: this.$t("duplicate"),
          click: "duplicate",
        },
        "-",
        {
          disabled: this.columns.length <= this.minColumns,
          icon: "trash",
          text: this.$t("delete"),
          click: "remove",
        },
      ];
    },
    rowOptions() {
      return [
        {
          icon: "angle-up",
          text: this.$t("insert.before"),
          click: "insertBefore",
        },
        {
          icon: "angle-down",
          text: this.$t("insert.after"),
          click: "insertAfter",
        },
        "-",
        {
          icon: "eraser",
          text: this.$t("field.table.clear"),
          click: "clear",
        },
        {
          disabled: !this.duplicate,
          icon: "copy",
          text: this.$t("duplicate"),
          click: "duplicate",
        },
        "-",
        {
          disabled: this.rows.length === 0,
          icon: "trash",
          text: this.$t("delete"),
          click: "remove",
        },
      ];
    },
  },
  methods: {
    columnOption(option, columnIndex) {
      switch (option) {
        case "insertBefore":
          this.insert("column", columnIndex, "before");
          break;
        case "insertAfter":
          this.insert("column", columnIndex, "after");
          break;
        case "clear":
          this.clear("column", columnIndex);
          break;
        case "duplicate":
          this.duplicateItem("column", columnIndex);
          break;
        case "remove":
          this.remove("column", columnIndex);
          break;
      }
    },
    rowOption(option, rowIndex) {
      switch (option) {
        case "insertBefore":
          this.insert("row", rowIndex, "before");
          break;
        case "insertAfter":
          this.insert("row", rowIndex, "after");
          break;
        case "clear":
          this.clear("row", rowIndex);
          break;
        case "duplicate":
          this.duplicateItem("row", rowIndex);
          break;
        case "remove":
          this.remove("row", rowIndex);
          break;
      }
    },
    showDialog(message, callback) {
      this.$panel.dialog.open({
        component: "k-remove-dialog",
        props: { text: message },
        on: {
          submit: () => {
            callback();
            this.update();
            this.$panel.dialog.close();
          },
        },
      });
    },
    add(type) {
      if (type === "column") {
        if (this.table.length === 0) {
          this.emptyColumnCount++;
        } else {
          this.table.forEach(column => column.push(""));
        }
      } else if (type === "row") {
        this.table.push(Array.from({ length: this.columns.length }).fill(""));
      }

      this.update();
    },
    insert(type, index, insert = "before") {
      const currentIndex = (type === "column")
        ? index
        : (this.hasHeaders
            ? index + 1
            : index);
      const insertIndex = (insert === "before")
        ? currentIndex
        : currentIndex + 1;

      if (type === "column") {
        if (this.table.length === 0) {
          this.emptyColumnCount++;
        } else {
          this.table.forEach(row => row.splice(insertIndex, 0, ""));
        }
      } else if (type === "row") {
        this.table.splice(insertIndex, 0, Array.from({ length: this.columns.length }).fill(""));
      }

      this.update();
    },
    clear(type, index) {
      const currentIndex = this.hasHeaders
        ? index + 1
        : index;

      if (type === "column") {
        this.table.forEach(row => row.splice(index, 1, ""));
      } else if (type === "row") {
        const row = this.table[currentIndex];
        row.forEach((_, columnIndex) => row.splice(columnIndex, 1, ""));
      }

      this.update();
    },
    duplicateItem(type, index) {
      const currentIndex = this.hasHeaders
        ? index + 1
        : index;

      if (type === "column") {
        if (this.table.length === 0) {
          this.emptyColumnCount++;
        } else {
          this.table.forEach(row => row.splice(index + 1, 0, row[index]));
        }
      } else if (type === "row") {
        this.table.splice(currentIndex, 0, [...this.table[currentIndex]]);
      }

      this.update();
    },
    remove(type, index) {
      if (type === "column") {
        const message = this.$t("field.table.delete.confirm.column");
        this.showDialog(message, () => {
          if (this.table.length === 0) {
            this.emptyColumnCount--;
          } else {
            this.table.forEach(column => column.splice(index, 1));
          }
        });
      } else if (type === "row") {
        const message = this.$t("field.table.delete.confirm.row");
        this.showDialog(message, () => {
          const currentIndex = this.hasHeaders
            ? index + 1
            : index;
          this.table.splice(currentIndex, 1);
        });
      } else if (type === "all") {
        const message = this.$t("field.table.delete.confirm.all");
        this.showDialog(message, () => {
          const emptyTable = this.hasHeaders
            ? [
                Array.from({ length: this.minColumns }).fill(""),
              ]
            : [];
          this.emptyColumnCount = this.minColumns;
          this.table.splice(0, this.table.length, ...emptyTable);
        });
      }
    },
    onDrag(event, type) {
      const { oldIndex: rawOldIndex, newIndex: rawNewIndex } = event;

      if (rawOldIndex === undefined || rawNewIndex === undefined || rawOldIndex === rawNewIndex) {
        return;
      }

      if (event.from && event.item) {
        event.item.remove();
        const children = Array.from(event.from.children);
        if (rawOldIndex >= children.length) {
          event.from.appendChild(event.item);
        } else {
          event.from.insertBefore(event.item, children[rawOldIndex] || null);
        }
      }

      if (type === "column") {
        const offset = this.hasIndexColumn ? 1 : 0;
        const oldColIndex = rawOldIndex - offset;
        const newColIndex = rawNewIndex - offset;

        const maxCol = this.columns.length - 1;
        const validOld = Math.max(0, Math.min(oldColIndex, maxCol));
        const validNew = Math.max(0, Math.min(newColIndex, maxCol));

        if (validOld === validNew) {
          return;
        }

        this.table.forEach((row) => {
          const [col] = row.splice(validOld, 1);
          row.splice(validNew, 0, col);
        });
      } else if (type === "row") {
        const maxRow = this.rows.length - 1;
        const validOld = Math.max(0, Math.min(rawOldIndex, maxRow));
        const validNew = Math.max(0, Math.min(rawNewIndex, maxRow));

        if (validOld === validNew) {
          return;
        }

        const offset = this.hasHeaders ? 1 : 0;
        const [row] = this.table.splice(validOld + offset, 1);
        this.table.splice(validNew + offset, 0, row);
      }

      this.update();
    },
    update() {
      this.$emit("input", this.table);
    },
  },
};
</script>
