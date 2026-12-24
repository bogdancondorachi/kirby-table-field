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
          :disabled="!canAddColumn"
          :text="$t('field.table.column')"
          icon="add"
          variant="filled"
          size="xs"
          @click="add('column')"
        />
        <k-button
          :title="$t('options')"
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

    <k-validator
      :count="table.length === 0 ? 0 : columns.length"
      :max="disabled ? null : maxColumns"
      :min="disabled || table.length === 0 ? null : minColumns"
      :required="required && !disabled"
    >
      <k-validator
        :count="rows.length"
        :max="disabled ? null : maxRows"
        :min="disabled || table.length === 0 ? null : minRows"
      >
        <k-empty
          v-if="columns.length === 0"
          icon="table"
          v-on="canInitialize ? { click: initializeTable } : {}"
        >
          {{ empty ?? $t('field.table.empty.columns') }}
        </k-empty>
        <div
          v-show="columns.length > 0"
          ref="table"
          :aria-disabled="disabled"
          :class="{ 'k-table-paginated': isPaginated }"
          :data-column-dragging="Boolean(draggedColumn)"
          :data-dragging="Boolean(draggedColumn || draggedRow)"
          :data-row-dragging="Boolean(draggedRow)"
          class="k-table"
        >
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
              @pointerleave="clearHoveredColumn"
              @pointerover="onTablePointerOver"
              @mousedown.capture="onSortHandlePointerDown"
            >
              <TableFieldHeader
                :align="hasAlignment"
                :columns="columns"
                :column-options="columnOptions"
                :disabled="disabled"
                :drag-options="columnDragOptions"
                :has-column-index="hasColumnIndex"
                :has-headers="hasHeaders"
                :has-index-column="hasIndexColumn"
                :has-options="hasOptions"
                :is-sortable="canDragColumns"
                @drag-end="onDragEnd"
                @drag-start="onDragStart"
                @item-option="itemOption"
                @update-cell="updateCell"
              />

              <TableFieldBody
                ref="body"
                :align="hasAlignment"
                :colspan="colspan"
                :disabled="disabled"
                :drag-options="rowDragOptions"
                :dragged-row-index="draggedRowIndex"
                :empty="empty"
                :has-index-column="hasIndexColumn"
                :has-options="hasOptions"
                :is-sortable="canDragRows"
                :marks="marks"
                :page-limit="limit"
                :page-offset="pageOffset"
                :row-offset="rowOffset"
                :row-options="rowOptions"
                :rows="rows"
                @drag-end="onDragEnd"
                @drag-start="onDragStart"
                @item-option="itemOption"
                @update-cell="updateCell"
              />
            </table>
          </div>
          <div v-if="columnGhostStyle" aria-hidden="true" class="k-table-column-ghost-clip">
            <div :style="columnGhostStyle" class="k-table-column-ghost-outline" />
          </div>
          <div v-if="rowGhostStyle" :style="rowGhostStyle" aria-hidden="true" class="k-table-row-ghost-outline" />
          <div v-if="focusOutlineStyle" :style="focusClipStyle" aria-hidden="true" class="k-table-focus-clip">
            <div :style="focusOutlineStyle" class="k-table-focus-outline" />
          </div>
          <k-pagination
            v-if="isPaginated"
            ref="pagination"
            :details="true"
            :limit="limit"
            :page="page"
            :total="rows.length"
            :class="{
              'k-table-pagination-prev-zone': draggedRowIndex !== null && page > 1,
              'k-table-pagination-next-zone': draggedRowIndex !== null && page * limit < rows.length,
              'k-table-pagination-prev-active': dragPageDirection === -1,
              'k-table-pagination-next-active': dragPageDirection === 1,
            }"
            class="k-table-pagination"
            @paginate="page = $event.page"
          />
        </div>

        <footer v-if="!disabled && columns.length > 0 && canAddRow">
          <k-button
            :text="$t('field.table.row')"
            icon="add"
            size="xs"
            variant="filled"
            @click="add('row')"
          />
        </footer>

        <span class="sr-only" role="status" aria-atomic="true">{{ moveAnnouncement }}</span>
      </k-validator>
    </k-validator>
  </k-field>
</template>

<script>
import { columnScrollSpeed } from "../table/columnAutoScroll.js";
import { createColumnDragController } from "../table/columnDrag.js";
import { columnCapacity } from "../table/columns.js";
import { parseCsv, prepareCsvTable } from "../table/csv.js";
import { downloadCsv, readCsvFile } from "../table/csvFile.js";
import { createRowDragController } from "../table/rowDrag.js";
import {
  appendColumn,
  clearColumn,
  duplicateColumn,
  insertColumn,
  moveColumn,
  moveRow,
  normalizeTable,
  removeColumn,
} from "../table/tableData.js";
import {
  moveDraggedCells,
  restoreDraggedCells,
  sortableIndices,
} from "../table/tableDrag.js";
import {
  columnGhostStyle,
  focusOutlineStyles,
  rowGhostStyle,
} from "../table/tableGeometry.js";
import TableFieldBody from "./TableFieldBody.vue";
import TableFieldHeader from "./TableFieldHeader.vue";

export default {
  components: {
    TableFieldBody,
    TableFieldHeader,
  },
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
      type: [Boolean, String],
      default: true,
    },
    limit: Number,
    marks: {
      type: [Boolean, Array],
      default: true,
    },
    maxColumns: Number,
    maxRows: Number,
    minColumns: Number,
    minRows: Number,
    prepend: {
      type: [Boolean, String],
      default: false,
    },
    sortable: {
      type: [Boolean, String],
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
      columnDrag: createColumnDragController({
        getColumn: () => this.draggedColumn,
        getScroll: () => this.$refs.tableScroll,
        onChange: event => this.onColumnDragChange(event),
        onGhostChange: header => this.updateColumnGhost(header),
      }),
      columnGhostStyle: null,
      visibleColumnCapacity: 1,
      dragNextSibling: null,
      draggedColumn: null,
      draggedCells: [],
      draggedRow: null,
      draggedRowIndex: null,
      dragPageDirection: 0,
      dragPagePointer: null,
      dragPageTimer: null,
      emptyColumnCount: 0,
      focusClipStyle: null,
      focusedCell: null,
      focusOutlineStyle: null,
      hasHorizontalScroll: false,
      hoveredColumn: null,
      moveAnnouncement: "",
      page: 1,
      rowDrag: createRowDragController({
        getRow: () => this.draggedRow,
        getScroll: () => this.$refs.tableScroll,
        onChange: () => this.onRowDragChange(),
        onPointerMove: pointer => this.onRowDragPointerMove(pointer),
      }),
      rowGhostStyle: null,
      table: normalizeTable(this.value),
      tableResizeObserver: null,
    };
  },
  computed: {
    canAddColumn() {
      return this.maxColumns == null || this.columns.length < this.maxColumns;
    },
    canAddRow() {
      return this.maxRows == null || this.rows.length < this.maxRows;
    },
    canImport() {
      return this.import;
    },
    canInitialize() {
      if (this.disabled || (this.minColumns == null && this.minRows == null)) {
        return false;
      }

      const columns = this.minColumns ?? 1;
      const rows = this.minRows ?? 0;
      return columns > 0
        && (this.maxColumns == null || columns <= this.maxColumns)
        && (this.maxRows == null || rows <= this.maxRows);
    },
    canDragColumns() {
      return this.canReorderColumns && this.hasColumnIndex;
    },
    canDragRows() {
      return this.canReorderRows && this.hasIndexColumn;
    },
    canReorderColumns() {
      return !this.disabled && (this.sortable === true || this.sortable === "columns");
    },
    canReorderRows() {
      return !this.disabled && (this.sortable === true || this.sortable === "rows");
    },
    colspan() {
      let span = this.columns.length;

      if (this.hasIndexColumn === true) {
        span++;
      }

      return span;
    },
    columns() {
      if (this.hasHeaders === true) {
        return this.table[0] ?? [];
      }

      return Array.from({
        length: this.table[0]?.length ?? this.emptyColumnCount,
      }).fill("");
    },
    hasAlignment() {
      return this.align;
    },
    hasColumnIndex() {
      return this.index === true || this.index === "columns";
    },
    hasData() {
      return this.table.some(row => row.some(cell => String(cell ?? "").trim() !== ""));
    },
    hasHeaders() {
      return this.headers;
    },
    hasIndexColumn() {
      return this.index === true || this.index === "rows";
    },
    hasOptions() {
      return !this.disabled && this.rows.length !== 0;
    },
    isPaginated() {
      return this.limit > 0 && this.rows.length > this.limit;
    },
    pageOffset() {
      return this.limit > 0
        ? (this.page - 1) * this.limit
        : 0;
    },
    rowOffset() {
      return this.hasHeaders === true
        ? 1
        : 0;
    },
    rows() {
      return this.table.slice(this.rowOffset);
    },
    dragOptions() {
      return {
        draggable: ".k-table-sortable-row",
        fallbackClass: "k-table-row-fallback",
        ghostClass: "k-table-row-ghost",
        onChange: this.onRowDragChange,
      };
    },
    columnDragOptions() {
      return {
        ...this.dragOptions,
        disabled: !this.canDragColumns,
        onChange: this.onColumnDragChange,
        scrollSpeed: columnScrollSpeed,
      };
    },
    rowDragOptions() {
      return {
        ...this.dragOptions,
        disabled: !this.canDragRows,
        scrollFn: this.rowDrag.onAutoScroll,
      };
    },
    columnOptions() {
      return index => [
        ...(this.canReorderColumns
          ? [
              {
                disabled: index === 0 || this.table.length === 0,
                icon: "angle-left",
                text: this.$t("field.table.move.left"),
                click: "moveLeft",
              },
              {
                disabled: index === this.columns.length - 1 || this.table.length === 0,
                icon: "angle-right",
                text: this.$t("field.table.move.right"),
                click: "moveRight",
              },
              "-",
            ]
          : []),
        {
          disabled: !this.canAddColumn,
          icon: "insert-column-before",
          text: this.$t("insert.before"),
          click: "insertBefore",
        },
        {
          disabled: !this.canAddColumn,
          icon: "insert-column-after",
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
          disabled: !this.duplicate || !this.canAddColumn,
          icon: "copy",
          text: this.$t("duplicate"),
          click: "duplicate",
        },
        "-",
        {
          icon: "trash",
          text: this.$t("delete"),
          click: "remove",
        },
      ];
    },
    rowOptions() {
      return index => [
        ...(this.canReorderRows
          ? [
              {
                disabled: index === 0,
                icon: "angle-up",
                text: this.$t("field.table.move.up"),
                click: "moveUp",
              },
              {
                disabled: index === this.rows.length - 1,
                icon: "angle-down",
                text: this.$t("field.table.move.down"),
                click: "moveDown",
              },
              "-",
            ]
          : []),
        {
          disabled: !this.canAddRow,
          icon: "insert-row-before",
          text: this.$t("insert.before"),
          click: "insertBefore",
        },
        {
          disabled: !this.canAddRow,
          icon: "insert-row-after",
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
          disabled: !this.duplicate || !this.canAddRow,
          icon: "copy",
          text: this.$t("duplicate"),
          click: "duplicate",
        },
        "-",
        {
          icon: "trash",
          text: this.$t("delete"),
          click: "remove",
        },
      ];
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
        disabled: this.columns.length === 0 && this.table.length === 0,
        icon: "trash",
        text: this.$t("delete.all"),
      });

      return options;
    },
  },
  watch: {
    index() {
      this.$nextTick(this.updateFocusedPosition);
    },
    value(value) {
      if (JSON.stringify(value) !== JSON.stringify(this.table)) {
        const table = normalizeTable(value);

        if (table.length === 0) {
          this.emptyColumnCount = 0;
        }

        this.table = table;
        this.clampPage();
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
    this.columnDrag.stop();
    this.rowDrag.stop();
    this.stopDragPagination();
    this.dragPagePointer = null;
  },
  methods: {
    initializeTable() {
      if (!this.canInitialize || this.columns.length !== 0) {
        throw new RangeError("Cannot initialize this table.");
      }

      const columns = this.minColumns ?? 1;
      const rows = (this.minRows ?? 0) + this.rowOffset;
      this.emptyColumnCount = columns;
      this.table = Array.from({ length: rows }, () => Array.from({ length: columns }).fill(""));
      this.update();
    },
    itemOption(type, option, index) {
      switch (option) {
        case "moveLeft":
        case "moveUp":
          this.move(type, index, -1);
          break;
        case "moveRight":
        case "moveDown":
          this.move(type, index, 1);
          break;
        case "insertBefore":
          this.insert(type, index, "before");
          break;
        case "insertAfter":
          this.insert(type, index, "after");
          break;
        case "clear":
          this.clear(type, index);
          break;
        case "duplicate":
          this.duplicateItem(type, index);
          break;
        case "remove":
          this.remove(type, index);
          break;
      }
    },
    move(type, index, direction) {
      const canReorder = type === "column"
        ? this.canReorderColumns
        : this.canReorderRows;
      const count = type === "column"
        ? this.columns.length
        : this.rows.length;
      const target = index + direction;

      if (!canReorder || index < 0 || index >= count || target < 0 || target >= count || this.table.length === 0) {
        throw new RangeError("Cannot move this table item.");
      }

      if (type === "column") {
        moveColumn(this.table, index, target);
      } else {
        moveRow(this.table, index + this.rowOffset, target + this.rowOffset);
        this.showRow(target);
      }

      this.moveAnnouncement = this.$t(`field.table.moved.${type}`, { position: target + 1, total: count });
      this.update();
      this.$nextTick(() => {
        const selector = type === "column"
          ? "thead .k-table-header"
          : "tbody tr";
        const item = type === "row"
          ? this.$refs.table?.querySelector(`${selector}[data-row-index="${target}"]`)
          : this.$refs.table?.querySelectorAll(selector)[target];
        item?.querySelector(".k-options-dropdown-toggle")?.focus();
      });
    },
    add(type) {
      if (type === "column") {
        if (this.table.length === 0) {
          if (this.hasHeaders) {
            this.table.push([""]);
          } else {
            this.emptyColumnCount++;
          }
        } else if (this.prepend === true || this.prepend === "columns") {
          insertColumn(this.table, 0);
        } else {
          appendColumn(this.table);
        }
      } else if (type === "row") {
        const row = Array.from({ length: this.columns.length }).fill("");
        if (this.prepend === true || this.prepend === "rows") {
          this.table.splice(this.rowOffset, 0, row);
          this.showRow(0);
        } else {
          this.table.push(row);
          this.showRow(this.rows.length - 1);
        }
      }

      this.update();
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
        this.showRow(insertIndex - this.rowOffset);
      }

      this.update();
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
        this.showRow(index);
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
    remove(type, index) {
      if (type === "column") {
        this.showDialog(this.$t("field.table.delete.confirm.column"), () => {
          if (this.table.length === 0) {
            this.emptyColumnCount--;
          } else {
            removeColumn(this.table, index);
            if (this.columns.length === 0) {
              this.table = [];
            }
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
          this.emptyColumnCount = 0;
          this.table = [];
        });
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
    updateCell(rowIndex, columnIndex, value) {
      this.table[rowIndex][columnIndex] = value;
      this.update();
    },
    update() {
      this.clampPage();
      this.$emit("input", this.table.map(row => [...row]));
      this.$nextTick(this.updateHorizontalScroll);
    },
    clampPage() {
      const lastPage = this.limit > 0
        ? Math.max(1, Math.ceil(this.rows.length / this.limit))
        : 1;
      this.page = Math.min(this.page, lastPage);
    },
    showRow(index) {
      if (this.limit > 0) {
        this.page = Math.floor(index / this.limit) + 1;
      }
    },
    onImportFile(event) {
      readCsvFile(
        event,
        content => this.importCsv(content),
        () => this.$panel.notification.error(this.$t("field.table.import.error")),
      );
    },
    importCsv(content) {
      const parsed = parseCsv(content);

      if (parsed.length === 0) {
        this.$panel.notification.error(this.$t("field.table.import.error"));
        return;
      }

      if (this.maxColumns === 0 && (this.minRows ?? 0) > 0) {
        this.$panel.notification.error(this.$t("field.table.import.rows.noColumns"));
        return;
      }

      const { table, truncated, columnsPadded, rowsTruncated, rowsPadded } = prepareCsvTable(
        parsed,
        this.hasHeaders,
        this.minColumns,
        this.maxColumns,
        this.minRows,
        this.maxRows,
      );

      const applyImport = () => {
        if (table.length === 0) {
          this.emptyColumnCount = 0;
        }
        this.table = table;
        this.update();

        const notices = [];
        if (truncated) {
          notices.push(this.$t("field.table.import.columns.truncated", { max: this.maxColumns }));
        }
        if (columnsPadded) {
          notices.push(this.$t("field.table.import.columns.padded", { min: this.minColumns }));
        }
        if (rowsTruncated) {
          notices.push(this.$t("field.table.import.rows.truncated", { max: this.maxRows }));
        }
        if (rowsPadded) {
          notices.push(this.$t("field.table.import.rows.padded", { min: this.minRows }));
        }

        if (notices.length > 0) {
          this.$panel.notification.open({
            icon: "alert",
            message: notices.join(" "),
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
    exportCsv() {
      if (!this.hasData) {
        return;
      }

      downloadCsv(this.table, this.name);
    },
    onDragStart(event, type) {
      const activeElement = document.activeElement;
      if (activeElement instanceof HTMLElement && this.focusedCell?.contains(activeElement)) {
        activeElement.blur();
      }
      this.dragNextSibling = event.item.nextSibling;

      if (type === "column") {
        const table = event.from.closest("table");

        this.draggedColumn = event.item;
        this.draggedCells = this.columnDrag.start(event, table);

        if (this.draggedCells.length > 0) {
          event.item.classList.add("k-table-column-dragging");
          this.updateColumnGhost(event.item);
        }
      } else if (type === "row") {
        this.draggedRow = event.item;
        this.draggedRowIndex = Number(event.item.dataset.rowIndex);
        this.rowDrag.start(event.originalEvent);
        this.tableResizeObserver.observe(this.draggedRow);
        this.updateRowGhost();
      }
      this.updateFocusOutline();
      this.closeWriterToolbarsAfterUpdate(true);
    },
    onDragEnd(event, type) {
      const { oldIndex: rawOldIndex, newIndex: rawNewIndex } = event;
      const sourceRowIndex = this.draggedRowIndex;
      let targetRowIndex = null;

      if (type === "row" && event.from && event.item) {
        const rowElements = Array.from(event.from.children)
          .filter(row => row.hasAttribute("data-row-index") && !row.classList.contains("k-table-row-fallback"));
        targetRowIndex = rowElements.length === this.rows.length
          ? rowElements.indexOf(event.item)
          : this.pageOffset + rawNewIndex;
      }

      restoreDraggedCells(this.draggedCells);
      this.draggedCells = [];

      if (type === "column" && event.item) {
        this.columnDrag.stop();
        event.item.classList.remove("k-table-column-dragging");
        this.draggedColumn = null;
        this.columnGhostStyle = null;
      } else if (type === "row" && this.draggedRow) {
        this.rowDrag.stop();
        this.stopDragPagination();
        this.tableResizeObserver.unobserve(this.draggedRow);
        this.draggedRow = null;
        this.rowGhostStyle = null;
      }

      // Put the dragged element back where Vue expects it,
      // the new order gets rendered from the updated table data
      if (event.from && event.item) {
        const nextRow = type === "row" && sourceRowIndex !== null
          ? Array.from(event.from.children).find(row =>
            row.dataset.rowIndex === String(sourceRowIndex + 1)
            && !row.classList.contains("k-table-row-fallback")) ?? null
          : this.dragNextSibling;
        event.from.insertBefore(event.item, nextRow);
      }

      this.dragNextSibling = null;
      this.draggedRowIndex = null;
      this.$nextTick(this.updateFocusOutline);
      this.closeWriterToolbarsAfterUpdate(false);

      if (type === "row") {
        if (sourceRowIndex !== null && Number.isInteger(targetRowIndex)
          && targetRowIndex >= 0 && targetRowIndex < this.rows.length) {
          if (sourceRowIndex !== targetRowIndex) {
            moveRow(this.table, sourceRowIndex + this.rowOffset, targetRowIndex + this.rowOffset);
            this.update();
          }
          this.showRow(targetRowIndex);
        }
        return;
      }

      if (rawOldIndex === undefined || rawNewIndex === undefined || rawOldIndex === rawNewIndex) {
        return;
      }

      if (type === "column") {
        const offset = this.hasIndexColumn === true
          ? 1
          : 0;
        const indices = sortableIndices(rawOldIndex, rawNewIndex, this.columns.length, offset);

        if (!indices) {
          return;
        }

        moveColumn(this.table, indices.from, indices.to);
      }

      this.update();
    },
    async closeWriterToolbarsAfterUpdate(dragging) {
      // Kirby positions newly opened toolbars on the next tick.
      await this.$nextTick();
      await this.$nextTick();
      if (Boolean(this.draggedColumn || this.draggedRow) === dragging) {
        this.$refs.body?.closeWriterToolbars();
      }
    },
    onColumnDragChange(event) {
      const firstColumn = this.hasIndexColumn ? 1 : 0;
      const newIndex = Math.max(firstColumn, Math.min(event.newIndex, firstColumn + this.columns.length - 1));

      moveDraggedCells(this.draggedCells, newIndex);
      this.updateColumnGhost(event.item);
    },
    onRowDragChange() {
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onRowDragPointerMove(pointer) {
      this.dragPagePointer = { clientX: pointer.clientX, clientY: pointer.clientY };
      const direction = this.dragPageDirectionAt(this.dragPagePointer);

      if (direction === this.dragPageDirection) {
        return;
      }

      this.stopDragPagination();
      if (direction !== 0) {
        this.dragPageDirection = direction;
        this.scheduleDragPage();
      }
    },
    dragPageDirectionAt(pointer) {
      const pagination = this.$refs.pagination?.$el;
      if (!pagination || !pointer) {
        return 0;
      }

      const table = this.$refs.table.getBoundingClientRect();
      const bar = pagination.getBoundingClientRect();
      const alongsideTable = pointer.clientY >= table.top && pointer.clientY <= table.bottom;
      const insideBar = pointer.clientX >= bar.left && pointer.clientX <= bar.right
        && pointer.clientY >= bar.top && pointer.clientY <= bar.bottom;
      let direction = 0;

      if (alongsideTable && pointer.clientX < table.left) {
        direction = -1;
      } else if (alongsideTable && pointer.clientX > table.right) {
        direction = 1;
      } else if (insideBar) {
        direction = pointer.clientX < bar.left + bar.width / 2
          ? -1
          : 1;
      }

      if ((direction === -1 && this.page === 1)
        || (direction === 1 && this.page * this.limit >= this.rows.length)) {
        return 0;
      }

      return direction;
    },
    scheduleDragPage() {
      this.dragPageTimer = setTimeout(() => {
        const lastPage = Math.ceil(this.rows.length / this.limit);
        const page = this.page + this.dragPageDirection;
        if (!this.draggedRow || page < 1 || page > lastPage
          || this.dragPageDirectionAt(this.dragPagePointer) !== this.dragPageDirection) {
          this.stopDragPagination();
          return;
        }

        this.page = page;
        this.$nextTick(() => {
          if (!this.draggedRow || this.page !== page) {
            return;
          }

          const body = this.draggedRow.parentNode;
          const pageRows = Array.from(body.children).filter((row) => {
            const index = Number(row.dataset.rowIndex);
            return row !== this.draggedRow && row.hasAttribute("data-row-index")
              && !row.classList.contains("k-table-row-fallback")
              && index >= this.pageOffset && index < this.pageOffset + this.limit;
          });
          const lastRow = pageRows[pageRows.length - 1];
          if (lastRow) {
            body.insertBefore(this.draggedRow, lastRow.nextSibling);
            this.onRowDragChange();
          }
        });
        if (page + this.dragPageDirection < 1 || page + this.dragPageDirection > lastPage) {
          this.stopDragPagination();
        } else {
          this.scheduleDragPage();
        }
      }, 600);
    },
    stopDragPagination() {
      clearTimeout(this.dragPageTimer);
      this.dragPageTimer = null;
      this.dragPageDirection = 0;
    },
    onSortHandlePointerDown(event) {
      if (event.button === 0 && event.target instanceof Element
        && event.target.closest(".k-table-sort-handle")) {
        // Kirby's sort handles are hidden from assistive technology.
        event.preventDefault();
      }
    },
    clearHoveredColumn() {
      this.hoveredColumn?.classList.remove("k-table-column-hovered");
      this.hoveredColumn = null;
    },
    onTablePointerOver(event) {
      const cell = event.pointerType !== "touch" && event.target instanceof Element
        ? event.target.closest("td.k-table-cell")
        : null;
      const header = cell?.closest("table")?.tHead?.rows[0]?.cells[cell.cellIndex];
      const column = header?.classList.contains("k-table-header")
        ? header
        : null;

      if (column !== this.hoveredColumn) {
        this.clearHoveredColumn();
        this.hoveredColumn = column;
        this.hoveredColumn?.classList.add("k-table-column-hovered");
      }
    },
    onColumnScroll() {
      this.updateHorizontalScroll();
      this.columnDrag.onScroll();
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onTableResize() {
      this.updateHorizontalScroll();
      this.updateRowGhost();
      this.updateFocusOutline();
    },
    onTableFocus(event) {
      const target = event.type === "focusin"
        ? event.target
        : event.relatedTarget;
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
        this.updateFocusedPosition();
      }

      this.updateFocusOutline();
    },
    updateFocusedPosition() {
      const table = this.$refs.tableScroll.querySelector("table");
      table.querySelectorAll(".k-table-focus-position").forEach(element => element.classList.remove("k-table-focus-position"));

      const cell = this.focusedCell;
      if (this.index !== true || !cell?.matches("td.k-table-cell") || !table.contains(cell)) {
        return;
      }

      const header = table.tHead?.rows[0]?.cells[cell.cellIndex];
      if (header?.matches(".k-table-header")) {
        header.classList.add("k-table-focus-position");
      }

      const rowIndex = cell.parentElement?.querySelector(":scope > .k-table-index-column");
      rowIndex?.classList.add("k-table-focus-position");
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
    updateColumnGhost(header) {
      if (this.draggedCells.length > 0) {
        const lastCell = this.draggedCells[this.draggedCells.length - 1].cell;
        this.columnGhostStyle = columnGhostStyle(this.$refs.table, this.$refs.tableScroll, header, lastCell);
      }
    },
    updateRowGhost() {
      if (!this.draggedRow) {
        return;
      }

      this.rowGhostStyle = rowGhostStyle(this.$refs.table, this.$refs.tableScroll, this.draggedRow);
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
  },
};
</script>
