<template>
  <thead>
    <k-draggable
      :options="dragOptions"
      :handle="true"
      element="tr"
      @start="$emit('drag-start', $event, 'column')"
      @end="$emit('drag-end', $event, 'column')"
    >
      <th
        v-if="hasIndexColumn"
        data-mobile="true"
        class="k-table-index-column"
      >
        #
      </th>

      <th
        v-for="(column, columnIndex) in columns"
        :key="columnIndex + '-header'"
        :data-align="align"
        data-mobile="true"
        class="k-table-column k-table-header"
        :class="[{ 'k-table-sortable-row': isSortable }]"
      >
        <k-bar>
          <div v-if="hasColumnIndex" class="k-table-column-control">
            <div class="k-table-column-index" v-text="columnLabel(columnIndex)" />
            <k-sort-handle v-if="isSortable" class="k-table-sort-handle" tabindex="-1" />
          </div>

          <k-text-input
            v-if="hasHeaders"
            :disabled="disabled"
            :spellcheck="false"
            :placeholder="!hasColumnIndex && hasIndexColumn ? `${$t('field.table.column')} ${columnIndex + 1}` : $t('field.table.column')"
            :value="column"
            @input="$emit('update-cell', 0, columnIndex, $event)"
          />
          <k-text v-else>
            {{ $t('field.table.column') }}
          </k-text>

          <k-options-dropdown
            v-if="!disabled"
            :options="columnOptions(columnIndex)"
            @option="$emit('item-option', 'column', $event, columnIndex)"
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
</template>

<script>
export default {
  props: {
    align: String,
    columns: {
      type: Array,
      required: true,
    },
    columnOptions: {
      type: Function,
      required: true,
    },
    disabled: Boolean,
    dragOptions: {
      type: Object,
      required: true,
    },
    hasColumnIndex: Boolean,
    hasHeaders: Boolean,
    hasIndexColumn: Boolean,
    hasOptions: Boolean,
    isSortable: Boolean,
  },
  emits: [
    "drag-end",
    "drag-start",
    "item-option",
    "update-cell",
  ],
  methods: {
    columnLabel(index) {
      let label = "";
      for (let position = index + 1; position > 0; position = Math.floor((position - 1) / 26)) {
        label = String.fromCharCode(65 + (position - 1) % 26) + label;
      }
      return label;
    },
  },
};
</script>
