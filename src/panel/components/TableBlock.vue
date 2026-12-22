<template>
  <k-block-figure
    :caption="content.caption"
    :caption-marks="captionMarks"
    :disabled="disabled"
    @open="open"
    @update="update"
  >
    <div ref="table" class="k-table">
      <table
        :style="{
          '--table-column-count': columns.length,
          '--table-column-capacity': visibleColumnCapacity,
        }"
      >
        <thead>
          <tr>
            <th
              v-for="(column, columnIndex) in columns"
              :key="columnIndex + 'header'"
              :data-align="hasAlignment"
              data-mobile="true"
              class="k-table-column"
            >
              <k-text-input
                v-if="hasHeaders"
                type="text"
                :spellcheck="false"
                :placeholder="`${$t('field.table.column')} ${columnIndex + 1}`"
                :value="column"
                @input="updateCell(0, columnIndex, $event)"
              />
              <k-text v-else>
                {{ $t("field.table.column") }} {{ columnIndex + 1 }}
              </k-text>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr v-if="rows.length === 0">
            <td :colspan="columns.length" class="k-table-empty">
              {{ tableField.empty ?? $t('field.table.empty.rows') }}
            </td>
          </tr>
          <tr v-for="(row, rowIndex) in rows" v-else :key="rowIndex">
            <td
              v-for="(cell, columnIndex) in row"
              :key="rowIndex + '-' + columnIndex"
              :data-align="hasAlignment"
              data-mobile="true"
              class="k-table-column"
            >
              <k-writer-input
                :inline="true"
                :nodes="false"
                :marks="tableField.marks"
                :spellcheck="false"
                :value="cell"
                @input="updateCell(rowIndex + rowOffset, columnIndex, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </k-block-figure>
</template>

<script>
import { columnCapacity } from "../columns.js";

export default {
  data() {
    return {
      visibleColumnCapacity: 1,
      tableResizeObserver: null,
    };
  },
  computed: {
    captionMarks() {
      return this.field("caption", { marks: true }).marks;
    },
    columns() {
      const firstRow = this.table[0] ?? [];

      return this.hasHeaders
        ? firstRow
        : Array.from({
            length: firstRow.length || this.tableField.minColumns || 2,
          }).fill("");
    },
    hasAlignment() {
      return this.tableField.align;
    },
    hasHeaders() {
      return this.tableField.headers !== false;
    },
    rowOffset() {
      return this.hasHeaders ? 1 : 0;
    },
    rows() {
      return this.hasHeaders
        ? this.table.slice(1)
        : this.table;
    },
    table() {
      const minColumns = this.tableField.minColumns ?? 2;
      const table = Array.isArray(this.content.table)
        ? this.content.table.filter(row => Array.isArray(row))
        : [];

      if (table.length === 0) {
        return this.hasHeaders
          ? [Array.from({ length: minColumns }).fill("")]
          : [];
      }

      const width = Math.max(minColumns, ...table.map(row => row.length));

      return table.map(row => [
        ...row.map(cell => cell ?? ""),
        ...Array.from({ length: width - row.length }).fill(""),
      ]);
    },
    tableField() {
      return this.field("table", {});
    },
  },
  mounted() {
    this.tableResizeObserver = new ResizeObserver(this.updateColumnCapacity);
    this.tableResizeObserver.observe(this.$refs.table);
    this.updateColumnCapacity();
  },
  beforeUnmount() {
    this.tableResizeObserver.disconnect();
  },
  methods: {
    updateColumnCapacity() {
      this.visibleColumnCapacity = columnCapacity(this.$refs.table.clientWidth);
    },
    updateCell(rowIndex, columnIndex, value) {
      const table = this.table.map(row => [...row]);
      table[rowIndex][columnIndex] = value;
      this.update({ table });
    },
  },
};
</script>
