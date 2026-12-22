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
import { fromPlainText, parseCsv, serializeCsv } from "../csv.js";
import {
  appendColumn,
  clearColumn,
  createEmptyTable,
  duplicateColumn,
  insertColumn,
  moveColumn,
  moveRow,
  normalizeTable,
  removeColumn,
} from "../tableData.js";
import {
  collectDraggedCells,
  columnAutoScrollDirection,
  columnScrollEdgeX,
  moveDraggedCells,
  moveDraggedColumnAtX,
  moveDraggedRowAtY,
  restoreDraggedCells,
} from "../tableDrag.js";
import {
  columnDragBounds,
  columnGhostStyle,
  focusOutlineStyles,
  rowGhostStyle,
} from "../tableGeometry.js";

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
      table: normalizeTable(this.value, this.headers === true, this.minColumns),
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
        const table = normalizeTable(value, this.headers === true, this.minColumns);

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
          appendColumn(this.table);
        }
      } else if (type === "row") {
        this.table.push(Array.from({ length: this.columns.length }).fill(""));
      }

      this.update();
    },
    clear(type, index) {
      if (type === "column") {
        clearColumn(this.table, index);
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
          duplicateColumn(this.table, index);
        }
      } else if (type === "row") {
        const currentIndex = index + this.rowOffset;
        this.table.splice(currentIndex, 0, [...this.table[currentIndex]]);
      }

      this.update();
    },
    exportCsv() {
      if (!this.hasData) {
        return;
      }

      const csv = serializeCsv(this.table);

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
    importCsv(content) {
      const parsed = parseCsv(content);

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
          .map(cell => fromPlainText(cell, isHeader));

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
          insertColumn(this.table, insertIndex);
        }
      } else if (type === "row") {
        this.table.splice(insertIndex, 0, Array.from({ length: this.columns.length }).fill(""));
      }

      this.update();
    },
    onDrag(event, type) {
      const { oldIndex: rawOldIndex, newIndex: rawNewIndex } = event;

      this.$nextTick(this.updateFocusOutline);
      restoreDraggedCells(this.draggedCells);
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

        moveColumn(this.table, validOld, validNew);
      } else if (type === "row") {
        const maxRow = this.rows.length - 1;
        const validOld = Math.max(0, Math.min(rawOldIndex, maxRow));
        const validNew = Math.max(0, Math.min(rawNewIndex, maxRow));

        if (validOld === validNew) {
          return;
        }

        moveRow(this.table, validOld + this.rowOffset, validNew + this.rowOffset);
      }

      this.update();
    },
    onColumnDragChange(event) {
      const firstColumn = this.hasIndexColumn ? 1 : 0;
      const newIndex = Math.max(firstColumn, Math.min(event.newIndex, firstColumn + this.columns.length - 1));

      moveDraggedCells(this.draggedCells, newIndex);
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
      const bounds = columnDragBounds(this.$refs.tableScroll, row);

      if (previousX === null || pointer.clientX === previousX
        || (pointer.clientY >= rowRect.top && pointer.clientY <= rowRect.bottom)
        || pointer.clientX < bounds.left || pointer.clientX > bounds.right) {
        return;
      }

      this.moveColumnAtX(pointer.clientX, Math.sign(pointer.clientX - previousX));
    },
    moveColumnAtX(x, direction) {
      const newIndex = moveDraggedColumnAtX(this.draggedColumn, x, direction);
      if (newIndex !== null) {
        this.onColumnDragChange({ item: this.draggedColumn, newIndex });
      }
    },
    moveColumnAtScrollEdge(pointer, direction, bounds) {
      const x = columnScrollEdgeX(pointer.x, bounds);
      if (x === null) {
        return;
      }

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

      const direction = columnAutoScrollDirection(pointer, scroll.getBoundingClientRect());
      if (direction === null) {
        this.columnAutoScrollTime = null;
        return;
      }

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

      const bounds = columnDragBounds(this.$refs.tableScroll, this.draggedColumn.parentNode);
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
        const bounds = columnDragBounds(this.$refs.tableScroll, this.draggedColumn.parentNode);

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

      if (moveDraggedRowAtY(this.draggedRow, pointer.clientY, previousY)) {
        this.onRowDragChange();
      }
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
        this.draggedCells = collectDraggedCells(table, event.oldIndex);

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
    remove(type, index) {
      if (type === "column") {
        this.showDialog(this.$t("field.table.delete.confirm.column"), () => {
          if (this.table.length === 0) {
            this.emptyColumnCount--;
          } else {
            removeColumn(this.table, index);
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
          this.table = createEmptyTable(this.headers === true, this.minColumns);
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
        this.columnGhostStyle = columnGhostStyle(this.$refs.table, this.$refs.tableScroll, header, lastCell);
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

      const styles = focusOutlineStyles(this.$refs.table, this.$refs.tableScroll, cell);

      if (!styles) {
        this.focusOutlineStyle = null;
        return;
      }

      this.focusClipStyle = styles.clip;
      this.focusOutlineStyle = styles.outline;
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

      this.rowGhostStyle = rowGhostStyle(this.$refs.table, this.$refs.tableScroll, this.draggedRow);
    },
  },
};
</script>
