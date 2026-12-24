![Kirby Table Field](./.github/preview.png)

![Version](https://img.shields.io/packagist/v/bogdancondorachi/kirby-table-field?style=for-the-badge&label=Version&labelColor=3d444d&color=096BDE)
![Dependency](https://img.shields.io/packagist/dependency-v/bogdancondorachi/kirby-table-field/getkirby%2Fcms?style=for-the-badge&label=Kirby&labelColor=3d444d&color=F4E162)
![Dependency](https://img.shields.io/packagist/dependency-v/bogdancondorachi/kirby-table-field/php?style=for-the-badge&label=PHP&labelColor=3d444d&color=7C72FF)
![Downloads](https://img.shields.io/packagist/dt/bogdancondorachi/kirby-table-field?style=for-the-badge&labelColor=3d444d&color=2DA44E)

# Kirby Table Field

> [!NOTE]
> This flexible yet powerful panel field is designed to effortlessly manage and display large datasets. It enables users to dynamically add, edit, and organize data in rows and columns, offering intuitive controls for adding, removing, duplicating, and rearranging entries. Ideal for handling complex data structures while ensuring a clean and user-friendly interface.

## Compatibility

| Plugin | Kirby CMS | PHP       |
| ------ | --------- | --------- |
| 3.x    | 6         | 8.3 – 8.6 |
| 2.x    | 4, 5      | 8.2 – 8.6 |

> [!IMPORTANT]
> For Kirby 6, use plugin version `3.x`. For Kirby 4 and 5, use plugin version `2.x`.

## Installation

### Composer

```bash
composer require bogdancondorachi/kirby-table-field
```

### Git Submodule
```bash
git submodule add -b main https://github.com/bogdancondorachi/kirby-table-field.git site/plugins/table-field
```

### Manual

Download the source code ZIP for your chosen version from the [releases page](https://github.com/bogdancondorachi/kirby-table-field/releases) and extract the folder to `/site/plugins/table-field`.

## Field Usage

### Add the field to your blueprint:
```yaml
fields:
  table:
    label: Table
    type: table
    # optional (see field properties)
```

### Field Properties:
| Name       | Type            | Default | Description                                                           |
|:-----------|:----------------|:--------|:----------------------------------------------------------------------|
| align      | `string`        | `-`     | Set the text alignment of the table                                   |
| disabled   | `bool`          | `-`     | If `true`, the field is no longer editable and will not be saved      |
| duplicate  | `bool`          | `true`  | Toggles duplicating columns and rows in the table                     |
| empty      | `string`        | `-`     | The placeholder text when the table or its rows are empty             |
| export     | `bool`          | `true`  | Toggles exporting the table as a CSV file                             |
| headers    | `bool`          | `true`  | Toggles the header row in the table                                   |
| help       | `string`        | `-`     | Optional help text below the field                                    |
| import     | `bool`          | `true`  | Toggles importing the table from a CSV file                           |
| index      | `bool`, `string` | `true` | Show indexes for both axes (`true`), neither (`false`), or only `columns` or `rows`. Hiding an axis index disables dragging on that axis; menu-based reordering remains available when enabled by `sortable`. |
| label      | `string`        | `-`     | Set the label above the field                                         |
| limit      | `int`           | `-`     | Maximum data rows per page; `0` or unset disables pagination          |
| marks      | `bool`, `array` | `true`  | Set the allowed HTML formats. Activate/deactivate them all by passing `true`/`false`                                                                                                          |
| maxColumns | `int`           | `-`     | Set the maximum allowed columns in the table                          |
| maxRows    | `int`           | `-`     | Set the maximum allowed rows in the table                             |
| minColumns | `int`           | `-`     | Set the minimum allowed columns in the table                          |
| minRows    | `int`           | `-`     | Set the minimum allowed rows in the table                             |
| prepend    | `bool`, `string` | `false` | Add new rows and columns at the start (`true`), at the end (`false`), or prepend only `columns` or `rows` |
| sortable   | `bool`, `string` | `true` | Reorder both axes (`true`), neither (`false`), or only `columns` or `rows` |
| translate  | `bool`          | `true`  | If `false`, the field will be disabled in non-default languages and cannot be translated. This is only relevant in multi-language setups.                                                                          |

### CSV import and export

Use the table's options menu to import or export a CSV file. These actions can be disabled with the `import` and `export` properties.

- Imports use UTF-8 and automatically detect comma or semicolon delimiters from the first row. Quoted cells and multiline values are supported.
- Importing replaces the table. If it contains data, confirmation is required first.
- Rows are padded to the same width. When configured, `minColumns` sets the minimum width and columns beyond `maxColumns` are discarded; either adjustment triggers a notice.
- If `minRows` or `maxRows` is set, imports are padded with empty rows or truncated to fit, with a notice. The header does not count as a data row.
- When headers are enabled, the first imported row becomes the header. Line breaks in headers are replaced with spaces.
- Exports use UTF-8 with a byte order mark and comma delimiters. Cell formatting is converted to plain text, so formatting is not retained when reimporting.

### Use the field in your template:

```php
<?php
$table = $page->table()->toTable();
if ($table->isNotEmpty()): ?>
  <table>
    <thead>
      <tr>
        <?php foreach ($table->headers() as $header): ?>
          <th><?= $header ?></th>
        <?php endforeach ?>
      </tr>
    </thead>
    <tbody>
      <?php foreach ($table->rows() as $row): ?>
        <tr>
          <?php foreach ($row as $cell): ?>
            <td><?= $cell ?></td>
          <?php endforeach ?>
        </tr>
      <?php endforeach ?>
    </tbody>
  </table>
<?php endif ?>
```

## Blocks Usage

### Add the block to your blueprint:
```yaml
fields:
  text:
    type: blocks
    fieldsets:
      - table
```
### Overwrite default blueprint:
```yaml
name: Table
icon: table
preview: dataTable
fields:
  table:
    type: table
  caption:
    type: writer
    icon: text
    inline: true
```
To overwrite the default blueprint, place your custom file in `/site/blueprints/blocks/table.yml`

### Overwrite default snippet:
```php
<?php
$table = $block->table()->toTable($block);
if ($table->isNotEmpty()): ?>
  <table>
    <thead>
      <tr>
        <?php foreach ($table->headers() as $header): ?>
          <th><?= $header ?></th>
        <?php endforeach ?>
      </tr>
    </thead>
    <tbody>
      <?php foreach ($table->rows() as $row): ?>
        <tr>
          <?php foreach ($row as $cell): ?>
            <td><?= $cell ?></td>
          <?php endforeach ?>
        </tr>
      <?php endforeach ?>
    </tbody>
  </table>
<?php endif ?>
```
To overwrite the default snippet, place your custom file in `/site/snippets/blocks/table.php`

## Buy me a coffee ☕

> [!NOTE]
> This plugin is provided free of charge & published under the permissive MIT License.  If you're using it for a commercial project or just want to help keep it alive, please consider [donating](https://github.com/sponsors/bogdancondorachi). Your support fuels future development!

## License

[MIT License](./LICENSE) Copyright © 2026 [Bogdan Condorachi](https://github.com/bogdancondorachi)
