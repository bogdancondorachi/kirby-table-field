<template>
  <k-draggable
    :options="dragOptions"
    :handle="true"
    element="tbody"
    @start="$emit('drag-start', $event, 'row')"
    @end="$emit('drag-end', $event, 'row')"
  >
    <tr v-if="rows.length === 0">
      <td :colspan="colspan" class="k-table-empty">
        {{ empty ?? $t('field.table.empty.rows') }}
      </td>
    </tr>

    <template v-else>
      <tr
        v-for="{ row, rowIndex } in renderedRows"
        v-show="isVisible(rowIndex) || rowIndex === draggedRowIndex"
        :key="'row-' + rowIndex"
        :class="[{ 'k-table-sortable-row': isSortable && rows.length > 1 }]"
        :data-page-visible="isVisible(rowIndex) || rowIndex === draggedRowIndex"
        :data-row-index="rowIndex"
        :data-sortable="isSortable && rows.length > 1"
      >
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

        <td
          v-for="(cell, columnIndex) in row"
          :key="rowIndex + '-' + columnIndex"
          :data-align="align"
          data-mobile="true"
          class="k-table-column k-table-cell"
        >
          <k-writer-input
            ref="writers"
            :disabled="disabled"
            :inline="true"
            :nodes="false"
            :marks="marks"
            :spellcheck="false"
            :value="cell"
            @input="$emit('update-cell', rowOffset + rowIndex, columnIndex, $event)"
          />
        </td>

        <td
          v-if="hasOptions"
          data-mobile="true"
          class="k-table-options-column"
        >
          <k-options-dropdown
            :options="rowOptions(rowIndex)"
            @option="$emit('item-option', 'row', $event, rowIndex)"
          />
        </td>
      </tr>
    </template>
  </k-draggable>
</template>

<script>
export default {
  props: {
    align: String,
    colspan: {
      type: Number,
      required: true,
    },
    disabled: Boolean,
    dragOptions: {
      type: Object,
      required: true,
    },
    draggedRowIndex: {
      type: Number,
      default: null,
    },
    empty: String,
    hasIndexColumn: Boolean,
    hasOptions: Boolean,
    index: [Number, Boolean],
    isSortable: Boolean,
    marks: [Boolean, Array],
    pageLimit: Number,
    pageOffset: {
      type: Number,
      default: 0,
    },
    rowOffset: {
      type: Number,
      required: true,
    },
    rowOptions: {
      type: Function,
      required: true,
    },
    rows: {
      type: Array,
      required: true,
    },
  },
  emits: [
    "drag-end",
    "drag-start",
    "item-option",
    "update-cell",
  ],
  computed: {
    renderedRows() {
      // Keep rows mounted while Sortable moves the dragged element between pages.
      return this.rows
        .map((row, rowIndex) => ({ row, rowIndex }))
        .filter(({ rowIndex }) => this.draggedRowIndex !== null || this.isVisible(rowIndex));
    },
  },
  methods: {
    closeWriterToolbars() {
      for (const writer of this.$refs.writers ?? []) {
        const editor = writer.editor;
        if (editor && !editor.selection.empty) {
          editor.setSelection(editor.selection.from);
        }
        writer.$refs.toolbar?.close();
      }
    },
    isVisible(index) {
      return !this.pageLimit || (index >= this.pageOffset && index < this.pageOffset + this.pageLimit);
    },
  },
};
</script>
