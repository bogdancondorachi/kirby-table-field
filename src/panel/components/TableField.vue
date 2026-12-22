<template>
  <k-field
    v-bind="$props"
    class="k-table-field"
    :class="[$attrs.class]"
    :input="false"
    :style="$attrs.style"
  >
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
        <k-dropdown
          ref="options"
          :options="tableOptions"
          align-x="end"
        />
      </k-button-group>
      <input
        v-if="canImport"
        ref="csvInput"
        accept=".csv,text/csv"
        hidden
        type="file"
        @change="onImportFile"
      >
    </template>

    <div ref="table" :aria-disabled="disabled" class="k-table">
      <div
        ref="tableScroll"
        class="k-table-scroll"
        :class="{ 'k-table-has-horizontal-scroll': hasHorizontalScroll }"
        @focusin="onTableFocus"
        @focusout="onTableFocus"
        @scroll="onColumnScroll"
      >
        <table
          :data-disabled="disabled"
          :data-indexed="hasIndexColumn"
          :style="{
            '--table-column-count': columns.length,
            '--table-column-capacity': visibleColumnCapacity,
            '--table-fixed-column-count': Number(hasIndexColumn) + Number(hasOptions),
          }"
          @pointerdown.capture="onSortHandlePointerDown"
          @mousedown.capture="onSortHandlePointerDown"
        >
          <!-- Header Row -->
          <thead>
            <k-draggable
              :options="columnDragOptions"
              :handle="true"
              element="tr"
              @start="onDragStart($event, 'column')"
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
                class="k-table-column k-table-header"
                :class="[{ 'k-table-sortable-row': isSortable }]"
              >
                <k-bar>
                  <k-sort-handle v-if="isSortable" class="k-table-sort-handle" tabindex="-1" />

                  <k-text-input
                    v-if="hasHeaders"
                    :disabled="disabled"
                    :spellcheck="false"
                    :placeholder="`${$t('field.table.column')} ${columnIndex + 1}`"
                    :value="column"
                    @input="updateCell(0, columnIndex, $event)"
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
            :options="rowDragOptions"
            :handle="true"
            element="tbody"
            @start="onDragStart($event, 'row')"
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
                    tabindex="-1"
                  />
                </td>

                <!-- Column -->
                <td
                  v-for="(cell, columnIndex) in row"
                  :key="rowIndex + '-' + columnIndex"
                  :data-align="hasAlignment"
                  data-mobile="true"
                  class="k-table-column k-table-cell"
                >
                  <k-writer-input
                    :disabled="disabled"
                    :inline="true"
                    :nodes="false"
                    :marks="marks"
                    :spellcheck="false"
                    :value="cell"
                    @input="updateCell(rowOffset + rowIndex, columnIndex, $event)"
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
      <div v-if="columnGhostStyle" aria-hidden="true" class="k-table-column-ghost-clip">
        <div :style="columnGhostStyle" class="k-table-column-ghost-outline" />
      </div>
      <div v-if="rowGhostStyle" :style="rowGhostStyle" aria-hidden="true" class="k-table-row-ghost-outline" />
      <div v-if="focusOutlineStyle" :style="focusClipStyle" aria-hidden="true" class="k-table-focus-clip">
        <div :style="focusOutlineStyle" class="k-table-focus-outline" />
      </div>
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
import { columnCapacity } from "../columns.js";

const columnScrollSensitivity = 30;
const columnScrollSpeed = 13;

export default {
  extends: "k-field",
  props: {
    align: String,
    duplicate: {
      type: Boolean,
      default: true,
    },
    empty: String,
    export: {
      type: Boolean,
      default: true,
    },
    headers: {
      type: Boolean,
      default: true,
    },
    import: {
      type: Boolean,
      default: true,
    },
    index: {
      type: [Number, Boolean],
      default: 1,
    },
    marks: {
      type: [Boolean, Array],
      default: true,
    },
    maxColumns: {
      type: Number,
      default: 8,
    },
    minColumns: {
      type: Number,
      default: 2,
    },
    sortable: {
      type: Boolean,
      default: true,
    },
    value: {
      type: Array,
      default: () => [],
    },
  },
  emits: ["input"],
  data() {
    return {
      columnAutoScrollFrame: null,
      columnAutoScrollPointer: null,
      columnAutoScrollTime: null,
      columnDragScrollLeft: null,
      columnGhostStyle: null,
      visibleColumnCapacity: 1,
      dragNextSibling: null,
      dragPointerX: null,
      dragPointerY: null,
      draggedColumn: null,
      draggedCells: [],
      draggedRow: null,
      emptyColumnCount: this.minColumns,
      focusClipStyle: null,
      focusedCell: null,
      focusOutlineStyle: null,
      hasHorizontalScroll: false,
      rowGhostStyle: null,
      table: this.toTable(this.value),
      tableResizeObserver: null,
    };
  },
  computed: {
    canImport() {
      return this.import;
    },
    colspan() {
      let span = this.columns.length;

      if (this.hasIndexColumn === true) {
        span++;
      }

      return span;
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
    columns() {
      if (this.hasHeaders === true) {
        return this.table[0] ?? Array.from({ length: this.minColumns }).fill("");
      }

      return Array.from({
        length: this.table[0]?.length ?? this.emptyColumnCount,
      }).fill("");
    },
    columnDragOptions() {
      return {
        ...this.dragOptions,
        onChange: this.onColumnDragChange,
        scrollSpeed: columnScrollSpeed,
      };
    },
    dragOptions() {
      return {
        disabled: !this.isSortable,
        draggable: ".k-table-sortable-row",
        fallbackClass: "k-table-row-fallback",
        ghostClass: "k-table-row-ghost",
        onChange: this.onRowDragChange,
      };
    },
    hasAlignment() {
      return this.align;
    },
    hasData() {
      return this.table.some(row => row.some(cell => String(cell ?? "").trim() !== ""));
    },
    hasHeaders() {
      return this.headers;
    },
    hasIndexColumn() {
      return this.isSortable || this.index !== false;
    },
    hasOptions() {
      return !this.disabled && this.rows.length !== 0;
    },
    isSortable() {
      return !this.disabled && this.index !== false && this.sortable;
    },
    rowOffset() {
      return this.hasHeaders === true
        ? 1
        : 0;
    },
    rowDragOptions() {
      return {
        ...this.dragOptions,
        scrollFn: this.onRowAutoScroll,
      };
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
    rows() {
      return this.table.slice(this.rowOffset);
    },
    tableOptions() {
      const options = [];

      if (this.import) {
        options.push({
          click: () => this.$refs.csvInput?.click(),
          icon: "upload",
          text: this.$t("field.table.import"),
        });
      }

      if (this.export) {
        options.push({
          click: () => this.exportCsv(),
          disabled: !this.hasData,
          icon: "download",
          text: this.$t("field.table.export"),
        });
      }

      if (options.length > 0) {
        options.push("-");
      }

      options.push({
        click: () => this.remove("all"),
        disabled: this.rows.length === 0 && this.columns.length <= this.minColumns,
        icon: "trash",
        text: this.$t("delete.all"),
      });

      return options;
    },
  },
  watch: {
    value(value) {
      if (JSON.stringify(value) !== JSON.stringify(this.table)) {
        const table = this.toTable(value);

        if (table.length === 0) {
          this.emptyColumnCount = this.minColumns;
        }

        this.table = table;
        this.$nextTick(this.updateHorizontalScroll);
      }
    },
  },
  mounted() {
    this.tableResizeObserver = new ResizeObserver(this.onTableResize);
    this.tableResizeObserver.observe(this.$refs.tableScroll);
    this.tableResizeObserver.observe(this.$refs.tableScroll.querySelector("table"));
    this.updateHorizontalScroll();
  },
  beforeUnmount() {
    this.tableResizeObserver.disconnect();
    this.stopColumnDragTracking();
    this.stopRowDragTracking();
  },
  methods: {
    add(type) {
      if (type === "column") {
        if (this.table.length === 0) {
          this.emptyColumnCount++;
        } else {
          this.table.forEach(row => row.push(""));
        }
      } else if (type === "row") {
        this.table.push(Array.from({ length: this.columns.length }).fill(""));
      }

      this.update();
    },
    clear(type, index) {
      if (type === "column") {
        this.table.forEach(row => row[index] = "");
      } else if (type === "row") {
        this.table[index + this.rowOffset].fill("");
      }

      this.update();
    },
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
    duplicateItem(type, index) {
      if (type === "column") {
        if (this.table.length === 0) {
          this.emptyColumnCount++;
        } else {
          this.table.forEach(row => row.splice(index + 1, 0, row[index]));
        }
      } else if (type === "row") {
        const currentIndex = index + this.rowOffset;
        this.table.splice(currentIndex, 0, [...this.table[currentIndex]]);
      }

      this.update();
    },
    emptyTable() {
      return this.headers === true
        ? [
            Array.from({ length: this.minColumns }).fill(""),
          ]
        : [];
    },
    escapeCsvCell(cell) {
      const value = this.toPlainText(cell);

      if (/[",\r\n]/.test(value)) {
        return `"${value.replace(/"/g, "\"\"")}"`;
      }

      return value;
    },
    exportCsv() {
      if (!this.hasData) {
        return;
      }

      const csv = this.table
        .map(row => row.map(cell => this.escapeCsvCell(cell)).join(","))
        .join("\r\n");

      const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const name = (this.name || "table").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "table";

      link.href = url;
      link.download = `${name}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    fromPlainText(value, isHeader = false) {
      const text = String(value ?? "");

      if (isHeader) {
        return text.replace(/\n+/g, " ");
      }

      return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>");
    },
    importCsv(content) {
      const parsed = this.parseCsv(content);

      if (parsed.length === 0) {
        this.$panel.notification.error(this.$t("field.table.import.error"));
        return;
      }

      const maxWidth = Math.max(...parsed.map(row => row.length));
      const truncated = maxWidth > this.maxColumns;
      const width = Math.max(this.minColumns, Math.min(maxWidth, this.maxColumns));

      const table = parsed.map((row, rowIndex) => {
        const isHeader = this.hasHeaders === true && rowIndex === 0;
        const cells = row
          .slice(0, width)
          .map(cell => this.fromPlainText(cell, isHeader));

        while (cells.length < width) {
          cells.push("");
        }

        return cells;
      });

      const applyImport = () => {
        this.table = table;
        this.update();

        if (truncated) {
          this.$panel.notification.open({
            icon: "alert",
            message: this.$t("field.table.import.truncated", { max: this.maxColumns }),
            theme: "notice",
          });
        } else {
          this.$panel.notification.success(this.$t("field.table.import.success"));
        }
      };

      if (this.hasData) {
        this.$panel.dialog.open({
          component: "k-text-dialog",
          props: {
            submitButton: {
              icon: "upload",
              text: this.$t("field.table.import"),
              theme: "notice",
            },
            text: this.$t("field.table.import.confirm"),
          },
          on: {
            submit: async () => {
              await this.$panel.dialog.close();
              applyImport();
            },
          },
        });
      } else {
        applyImport();
      }
    },
    insert(type, index, insert = "before") {
      const currentIndex = type === "column"
        ? index
        : index + this.rowOffset;
      const insertIndex = insert === "before"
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
    onDrag(event, type) {
      const { oldIndex: rawOldIndex, newIndex: rawNewIndex } = event;

      this.$nextTick(this.updateFocusOutline);
      this.draggedCells.forEach(({ cell, nextSibling }) => {
        cell.parentNode.insertBefore(cell, nextSibling);
        cell.classList.remove("k-table-column-ghost");
      });
      this.draggedCells = [];

      if (type === "column" && event.item) {
        this.stopColumnDragTracking();
        event.item.classList.remove("k-table-column-dragging");
        this.draggedColumn = null;
        this.dragPointerX = null;
        this.columnGhostStyle = null;
      } else if (type === "row" && this.draggedRow) {
        this.stopRowDragTracking();
        this.tableResizeObserver.unobserve(this.draggedRow);
        this.draggedRow = null;
        this.dragPointerY = null;
        this.rowGhostStyle = null;
      }

      // Put the dragged element back where Vue expects it,
      // the new order gets rendered from the updated table data
      if (event.from && event.item) {
        event.from.insertBefore(event.item, this.dragNextSibling);
      }

      this.dragNextSibling = null;

      if (rawOldIndex === undefined || rawNewIndex === undefined || rawOldIndex === rawNewIndex) {
        return;
      }

      if (type === "column") {
        const offset = this.hasIndexColumn === true
          ? 1
          : 0;
        const maxCol = this.columns.length - 1;
        const validOld = Math.max(0, Math.min(rawOldIndex - offset, maxCol));
        const validNew = Math.max(0, Math.min(rawNewIndex - offset, maxCol));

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

        const [row] = this.table.splice(validOld + this.rowOffset, 1);
        this.table.splice(validNew + this.rowOffset, 0, row);
      }

      this.update();
    },
    onColumnDragChange(event) {
      const firstColumn = this.hasIndexColumn ? 1 : 0;
      const newIndex = Math.max(firstColumn, Math.min(event.newIndex, firstColumn + this.columns.length - 1));

      this.draggedCells.forEach(({ cell }) => {
        const row = cell.parentNode;
        const target = row.children[newIndex];
        const currentIndex = Array.from(row.children).indexOf(cell);

        row.insertBefore(cell, currentIndex < newIndex
          ? target.nextSibling
          : target);
      });

      this.updateColumnGhost(event.item);
    },
    onColumnPointerMove(event) {
      if (!this.draggedColumn) {
        return;
      }

      const pointer = event.touches ? event.touches[0] : event;
      if (!pointer) {
        return;
      }

      this.columnAutoScrollPointer = { x: pointer.clientX, y: pointer.clientY };
      if (this.columnAutoScrollFrame === null) {
        this.columnAutoScrollFrame = requestAnimationFrame(this.onColumnAutoScroll);
      }

      const previousX = this.dragPointerX;
      this.dragPointerX = pointer.clientX;
      const row = this.draggedColumn.parentNode;
      const rowRect = this.draggedColumn.getBoundingClientRect();
      const bounds = this.columnDragBounds(row);

      if (previousX === null || pointer.clientX === previousX
        || (pointer.clientY >= rowRect.top && pointer.clientY <= rowRect.bottom)
        || pointer.clientX < bounds.left || pointer.clientX > bounds.right) {
        return;
      }

      this.moveColumnAtX(pointer.clientX, Math.sign(pointer.clientX - previousX));
    },
    moveColumnAtX(x, direction) {
      const row = this.draggedColumn.parentNode;
      const columns = Array.from(row.querySelectorAll(".k-table-header"));
      const target = columns.find((column) => {
        const rect = column.getBoundingClientRect();
        return x >= rect.left && x < rect.right;
      });
      const currentIndex = columns.indexOf(this.draggedColumn);
      const targetIndex = columns.indexOf(target);

      if (targetIndex === -1 || targetIndex === currentIndex
        || (targetIndex > currentIndex && direction < 0)
        || (targetIndex < currentIndex && direction > 0)) {
        return;
      }

      row.insertBefore(this.draggedColumn, targetIndex > currentIndex
        ? target.nextElementSibling
        : target);
      const newIndex = Array.from(row.children).indexOf(this.draggedColumn);
      this.onColumnDragChange({ item: this.draggedColumn, newIndex });
    },
    moveColumnAtScrollEdge(pointer, direction, bounds) {
      if (bounds.right <= bounds.left) {
        return;
      }

      const padding = Math.min(0.5, (bounds.right - bounds.left) / 2);
      const x = Math.max(bounds.left + padding, Math.min(pointer.x, bounds.right - padding));
      this.moveColumnAtX(x, direction);
    },
    onColumnAutoScroll(time) {
      this.columnAutoScrollFrame = null;
      const pointer = this.columnAutoScrollPointer;
      const scroll = this.$refs.tableScroll;
      if (!this.draggedColumn || !pointer || !scroll) {
        this.columnAutoScrollTime = null;
        return;
      }

      const rect = scroll.getBoundingClientRect();
      const inside = pointer.x >= rect.left && pointer.x <= rect.right
        && pointer.y >= rect.top && pointer.y <= rect.bottom;
      const nearLeft = pointer.x < rect.left + columnScrollSensitivity;
      const nearRight = pointer.x > rect.right - columnScrollSensitivity;
      if (inside || (!nearLeft && !nearRight)) {
        this.columnAutoScrollTime = null;
        return;
      }

      const direction = nearLeft && nearRight
        ? (pointer.x < (rect.left + rect.right) / 2 ? -1 : 1)
        : (nearLeft ? -1 : 1);
      const elapsed = this.columnAutoScrollTime === null
        ? 16
        : Math.min(time - this.columnAutoScrollTime, 50);
      this.columnAutoScrollTime = time;
      const previousScroll = scroll.scrollLeft;
      scroll.scrollLeft += direction * columnScrollSpeed * elapsed / 24;
      if (scroll.scrollLeft === previousScroll) {
        this.columnAutoScrollTime = null;
        return;
      }

      const bounds = this.columnDragBounds(this.draggedColumn.parentNode);
      this.moveColumnAtScrollEdge(pointer, direction, bounds);
      this.columnAutoScrollFrame = requestAnimationFrame(this.onColumnAutoScroll);
    },
    onColumnScroll() {
      this.updateHorizontalScroll();
      if (this.draggedColumn) {
        const scroll = this.$refs.tableScroll;
        const direction = Math.sign(scroll.scrollLeft - this.columnDragScrollLeft);
        this.columnDragScrollLeft = scroll.scrollLeft;
        const pointer = this.columnAutoScrollPointer;
        const rect = scroll.getBoundingClientRect();
        const bounds = this.columnDragBounds(this.draggedColumn.parentNode);

        if (direction && pointer
          && pointer.x >= rect.left && pointer.x <= rect.right
          && pointer.y >= rect.top && pointer.y <= rect.bottom
          && (pointer.x <= bounds.left || pointer.x >= bounds.right)) {
          this.moveColumnAtScrollEdge(pointer, direction, bounds);
        }
        this.updateColumnGhost(this.draggedColumn);
      }
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onRowDragChange() {
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onSortHandlePointerDown(event) {
      if (event.button === 0 && event.target instanceof Element
        && event.target.closest(".k-table-sort-handle")) {
        // Kirby's sort handles are hidden from assistive technology.
        event.preventDefault();
      }
    },
    onRowAutoScroll(_offsetX, offsetY, _event, _touchEvent, scrollElement) {
      if (scrollElement === this.$refs.tableScroll) {
        scrollElement.scrollTop += offsetY;
        return;
      }

      return "continue";
    },
    onRowPointerMove(event) {
      if (!this.draggedRow) {
        return;
      }

      const pointer = event.touches ? event.touches[0] : event;
      if (!pointer) {
        return;
      }

      const previousY = this.dragPointerY;
      this.dragPointerY = pointer.clientY;
      const body = this.draggedRow.parentNode;
      const bodyRect = body.getBoundingClientRect();
      const scrollRect = this.$refs.tableScroll.getBoundingClientRect();

      if (previousY === null || pointer.clientY === previousY
        || (pointer.clientX >= scrollRect.left && pointer.clientX <= scrollRect.right
          && pointer.clientY >= bodyRect.top && pointer.clientY <= bodyRect.bottom)) {
        return;
      }

      const rows = Array.from(body.children)
        .filter(row => row.matches(".k-table-sortable-row")
          && !row.classList.contains("k-table-row-fallback"));
      const first = rows[0];
      const last = rows[rows.length - 1];
      const target = pointer.clientY < first.getBoundingClientRect().top
        ? first
        : pointer.clientY > last.getBoundingClientRect().bottom
          ? last
          : rows.find((row) => {
              const rect = row.getBoundingClientRect();
              return pointer.clientY >= rect.top && pointer.clientY < rect.bottom;
            });
      const currentIndex = rows.indexOf(this.draggedRow);
      const targetIndex = rows.indexOf(target);

      if (targetIndex === -1 || targetIndex === currentIndex
        || (targetIndex > currentIndex && pointer.clientY < previousY)
        || (targetIndex < currentIndex && pointer.clientY > previousY)) {
        return;
      }

      body.insertBefore(this.draggedRow, targetIndex > currentIndex
        ? target.nextElementSibling
        : target);
      this.onRowDragChange();
    },
    onTableResize() {
      this.updateHorizontalScroll();
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onTableFocus(event) {
      const target = event.type === "focusin" ? event.target : event.relatedTarget;
      let cell = null;

      if (target instanceof Element && this.$refs.tableScroll.contains(target)) {
        cell = target.closest(".k-table-cell");
        if (!cell && target.matches(".k-text-input")) {
          cell = target.closest(".k-table-header");
        }
      }

      if (this.focusedCell !== cell) {
        if (this.focusedCell) {
          this.tableResizeObserver.unobserve(this.focusedCell);
        }
        this.focusedCell = cell;
        if (cell) {
          this.tableResizeObserver.observe(cell);
        }
      }

      this.updateFocusOutline();
    },
    onDragStart(event, type) {
      this.dragNextSibling = event.item.nextSibling;

      if (type === "column") {
        const table = event.from.closest("table");

        this.draggedColumn = event.item;
        this.columnDragScrollLeft = this.$refs.tableScroll.scrollLeft;
        const pointer = event.originalEvent?.touches?.[0] ?? event.originalEvent;
        this.dragPointerX = pointer?.clientX ?? null;
        document.addEventListener("pointermove", this.onColumnPointerMove);
        document.addEventListener("mousemove", this.onColumnPointerMove);
        document.addEventListener("touchmove", this.onColumnPointerMove, { passive: true });
        this.draggedCells = Array.from(table.tBodies[0].rows)
          .map(row => row.children[event.oldIndex])
          .filter(cell => cell?.classList.contains("k-table-cell"))
          .map((cell) => {
            cell.classList.add("k-table-column-ghost");
            return { cell, nextSibling: cell.nextSibling };
          });

        if (this.draggedCells.length > 0) {
          event.item.classList.add("k-table-column-dragging");
          this.updateColumnGhost(event.item);
        }
      } else if (type === "row") {
        this.draggedRow = event.item;
        const pointer = event.originalEvent?.touches?.[0] ?? event.originalEvent;
        this.dragPointerY = pointer?.clientY ?? null;
        document.addEventListener("pointermove", this.onRowPointerMove);
        document.addEventListener("mousemove", this.onRowPointerMove);
        document.addEventListener("touchmove", this.onRowPointerMove, { passive: true });
        this.tableResizeObserver.observe(this.draggedRow);
        this.updateRowGhost();
      }
      this.updateFocusOutline();
    },
    columnDragBounds(row) {
      const scrollRect = this.$refs.tableScroll.getBoundingClientRect();
      const index = row.querySelector(".k-table-index-column");
      const options = row.querySelector(".k-table-options-column");

      return {
        left: index
          ? Math.max(scrollRect.left, index.getBoundingClientRect().right)
          : scrollRect.left,
        right: options
          ? Math.min(scrollRect.right, options.getBoundingClientRect().left)
          : scrollRect.right,
      };
    },
    onImportFile(event) {
      const file = event.target.files?.[0];
      event.target.value = "";

      if (!file) {
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        this.importCsv(String(reader.result ?? ""));
      };

      reader.onerror = () => {
        this.$panel.notification.error(this.$t("field.table.import.error"));
      };

      reader.readAsText(file, "UTF-8");
    },
    parseCsv(text) {
      const content = text.replace(/^\uFEFF/, "");

      if (content.trim() === "") {
        return [];
      }

      // Auto-detect comma vs semicolon delimiter from the first row outside quotes
      let commas = 0;
      let semicolons = 0;
      let inQuotes = false;

      for (let i = 0; i < content.length; i++) {
        const char = content[i];

        if (char === "\"") {
          if (inQuotes && content[i + 1] === "\"") {
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (!inQuotes) {
          if (char === "\r" || char === "\n") {
            break;
          }
          if (char === ",") {
            commas++;
          } else if (char === ";") {
            semicolons++;
          }
        }
      }

      const delimiter = semicolons > commas ? ";" : ",";
      const rows = [];
      let row = [];
      let cell = "";
      inQuotes = false;

      for (let i = 0; i < content.length; i++) {
        const char = content[i];
        const next = content[i + 1];

        if (inQuotes) {
          if (char === "\"") {
            if (next === "\"") {
              cell += "\"";
              i++;
            } else {
              inQuotes = false;
            }
          } else if (char === "\r") {
            cell += "\n";
            if (next === "\n") {
              i++;
            }
          } else {
            cell += char;
          }
        } else if (char === "\"") {
          inQuotes = true;
        } else if (char === delimiter) {
          row.push(cell);
          cell = "";
        } else if (char === "\r" || char === "\n") {
          if (char === "\r" && next === "\n") {
            i++;
          }
          row.push(cell);
          rows.push(row);
          row = [];
          cell = "";
        } else {
          cell += char;
        }
      }

      if (cell !== "" || row.length > 0) {
        row.push(cell);
        rows.push(row);
      }

      while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") {
        rows.pop();
      }

      return rows;
    },
    remove(type, index) {
      if (type === "column") {
        this.showDialog(this.$t("field.table.delete.confirm.column"), () => {
          if (this.table.length === 0) {
            this.emptyColumnCount--;
          } else {
            this.table.forEach(row => row.splice(index, 1));
          }
        });
      } else if (type === "row") {
        this.showDialog(this.$t("field.table.delete.confirm.row"), () => {
          const columnCount = this.columns.length;
          this.table.splice(index + this.rowOffset, 1);

          if (this.hasHeaders === false && this.table.length === 0) {
            this.emptyColumnCount = columnCount;
          }
        });
      } else if (type === "all") {
        this.showDialog(this.$t("field.table.delete.confirm.all"), () => {
          this.emptyColumnCount = this.minColumns;
          this.table = this.emptyTable();
        });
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
    stopColumnDragTracking() {
      document.removeEventListener("pointermove", this.onColumnPointerMove);
      document.removeEventListener("mousemove", this.onColumnPointerMove);
      document.removeEventListener("touchmove", this.onColumnPointerMove);
      if (this.columnAutoScrollFrame !== null) {
        cancelAnimationFrame(this.columnAutoScrollFrame);
      }
      this.columnAutoScrollFrame = null;
      this.columnAutoScrollPointer = null;
      this.columnAutoScrollTime = null;
      this.columnDragScrollLeft = null;
    },
    stopRowDragTracking() {
      document.removeEventListener("pointermove", this.onRowPointerMove);
      document.removeEventListener("mousemove", this.onRowPointerMove);
      document.removeEventListener("touchmove", this.onRowPointerMove);
    },
    toPlainText(value) {
      const html = String(value ?? "").replace(/<br\s*\/?>/gi, "\n");
      const doc = new DOMParser().parseFromString(html, "text/html");

      return (doc.body.textContent ?? "").replace(/\u00A0/g, " ");
    },
    toTable(value) {
      let table = Array.isArray(value)
        ? value.filter(row => Array.isArray(row)).map(row => row.map(cell => cell ?? ""))
        : [];

      if (table.length === 0) {
        return this.emptyTable();
      }

      // Give all rows the same number of columns
      const width = Math.max(this.minColumns, ...table.map(row => row.length));

      table = table.map(row => [
        ...row,
        ...Array.from({ length: width - row.length }).fill(""),
      ]);

      return table;
    },
    update() {
      this.$emit("input", this.table.map(row => [...row]));
      this.$nextTick(this.updateHorizontalScroll);
    },
    updateCell(rowIndex, columnIndex, value) {
      this.table[rowIndex][columnIndex] = value;
      this.update();
    },
    updateColumnGhost(header) {
      if (this.draggedCells.length > 0) {
        const lastCell = this.draggedCells[this.draggedCells.length - 1].cell;
        const headerRect = header.getBoundingClientRect();
        const tableRect = this.$refs.table.getBoundingClientRect();
        const bounds = this.columnDragBounds(header.parentNode);
        const borderWidth = Number.parseFloat(getComputedStyle(header).borderLeftWidth);
        const left = Math.max(headerRect.left + borderWidth, bounds.left);
        const right = Math.min(headerRect.right, bounds.right);

        if (right <= left) {
          this.columnGhostStyle = null;
          return;
        }

        this.columnGhostStyle = {
          top: `${headerRect.top - tableRect.top}px`,
          left: `${left - tableRect.left}px`,
          width: `${right - left}px`,
          height: `${lastCell.getBoundingClientRect().bottom - headerRect.top}px`,
        };
      }
    },
    updateFocusOutline() {
      const cell = this.focusedCell;
      if (!cell || !this.$refs.tableScroll.contains(cell)
        || cell === this.draggedColumn || cell.classList.contains("k-table-column-ghost")
        || this.draggedRow?.contains(cell)) {
        this.focusOutlineStyle = null;
        return;
      }

      const cellRect = cell.getBoundingClientRect();
      const tableRect = this.$refs.table.getBoundingClientRect();
      const cellStyle = getComputedStyle(cell);
      const bottom = cellRect.bottom - Number.parseFloat(cellStyle.borderBottomWidth);
      const row = this.$refs.tableScroll.querySelector("thead tr");
      const bounds = this.columnDragBounds(row);
      const left = Math.max(cellRect.left + Number.parseFloat(cellStyle.borderLeftWidth), bounds.left);
      const right = Math.min(cellRect.right, bounds.right);

      if (right <= left) {
        this.focusOutlineStyle = null;
        return;
      }

      this.focusClipStyle = {
        clipPath: `inset(-2px ${tableRect.right - bounds.right - 2}px -2px ${bounds.left - tableRect.left - 2}px)`,
      };
      this.focusOutlineStyle = {
        top: `${cellRect.top - tableRect.top}px`,
        left: `${left - tableRect.left}px`,
        width: `${right - left}px`,
        height: `${bottom - cellRect.top}px`,
      };
    },
    updateHorizontalScroll() {
      const scroll = this.$refs.tableScroll;
      if (scroll) {
        const index = scroll.querySelector("thead .k-table-index-column");
        const options = scroll.querySelector("thead .k-table-options-column");
        const fixedWidth = (index?.getBoundingClientRect().width ?? 0)
          + (options?.getBoundingClientRect().width ?? 0);
        this.visibleColumnCapacity = columnCapacity(scroll.clientWidth, fixedWidth);
        this.hasHorizontalScroll = scroll.scrollWidth > scroll.clientWidth;
      }
    },
    updateRowGhost() {
      if (!this.draggedRow) {
        return;
      }

      const rowRect = this.draggedRow.getBoundingClientRect();
      const scrollRect = this.$refs.tableScroll.getBoundingClientRect();
      const tableRect = this.$refs.table.getBoundingClientRect();
      const borderWidth = Number.parseFloat(getComputedStyle(this.draggedRow.cells[0]).borderBottomWidth);
      const left = Math.max(rowRect.left, scrollRect.left);
      const right = Math.min(rowRect.right, scrollRect.right);

      if (right <= left) {
        this.rowGhostStyle = null;
        return;
      }

      this.rowGhostStyle = {
        top: `${rowRect.top - tableRect.top}px`,
        left: `${left - tableRect.left}px`,
        width: `${right - left}px`,
        height: `${rowRect.height - borderWidth}px`,
      };
    },
  },
};
</script>
